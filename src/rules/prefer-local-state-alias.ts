import type { TSESTree } from '@typescript-eslint/utils';
import { createRule } from '../create-rule.js';
import { TastyContext } from '../context.js';
import { BUILT_IN_STATE_PREFIXES } from '../constants.js';
import { getStringValue, unwrapExpression } from '../utils.js';

type MessageIds = 'preferLocalStateAlias';

interface Candidate {
  id: TSESTree.Identifier;
  value: string;
}

/** `CLEAR_TEXT_MOVING` or `clearTextMoving` → `@clear-text-moving`. */
function aliasFromName(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^[^A-Za-z]+|-+$/g, '')
    .toLowerCase();
  return `@${words || 'state'}`;
}

/**
 * Whether a state expression is one term, with no `&`, `|`, `^` or `,`
 * outside parentheses, brackets and quotes. An alias is one unit, so it can
 * stand for such a term anywhere a term goes.
 */
function isSingleTerm(value: string): boolean {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '(' || ch === '[') {
      depth++;
    } else if (ch === ')' || ch === ']') {
      depth--;
    } else if (depth === 0 && '&|^,'.includes(ch) && value[i + 1] !== '=') {
      return false;
    }
  }
  return true;
}

/**
 * Whether the text before an interpolation leaves it where a state term goes:
 * no quote or bracket is open, and every open parenthesis groups terms. One
 * that opens a function, such as `:has(`, `@media(` or `@root(`, holds CSS or
 * a query, where an alias does not go.
 */
function isAtStateLevel(before: string): boolean {
  const groups: boolean[] = [];
  let quote = '';
  let brackets = 0;
  let last = '';
  for (const ch of before) {
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === '[') {
      brackets++;
    } else if (ch === ']') {
      brackets--;
    } else if (brackets === 0 && ch === '(') {
      groups.push(last === '' || '&|!^,('.includes(last));
    } else if (brackets === 0 && ch === ')') {
      groups.pop();
    }
    if (ch.trim()) last = ch;
  }
  return !quote && brackets === 0 && groups.every(Boolean);
}

/**
 * Whether `@alias` can replace the interpolation at `index` of a template key
 * without changing what the key means. An alias resolves as one unit, while
 * Tasty's `|` binds tighter than `&`: with `X = 'a & b'`, `${X} | hovered` is
 * `a & (b | hovered)`, but `@x | hovered` is `(a & b) | hovered`. So the
 * interpolation must be the whole key, sit in its own parentheses, or hold a
 * single term.
 */
function isReplaceableInterpolation(
  template: TSESTree.TemplateLiteral,
  index: number,
  value: string,
): boolean {
  const quasis = template.quasis.map((quasi) => quasi.value.cooked);
  if (quasis.some((quasi) => quasi === null)) return false;
  const text = quasis as string[];

  // Every other interpolation stands in as one term.
  const before = text.slice(0, index + 1).join('x');
  const after = text[index + 1];
  if (!isAtStateLevel(before)) return false;

  const isWholeKey =
    template.expressions.length === 1 &&
    before.trim() === '' &&
    after.trim() === '';
  const isGrouped =
    before.trimEnd().endsWith('(') && after.trimStart().startsWith(')');
  return isWholeKey || isGrouped || isSingleTerm(value);
}

export default createRule<[], MessageIds>({
  name: 'prefer-local-state-alias',
  meta: {
    type: 'suggestion',
    docs: {
      description:
        'Prefer a local state alias to a constant used only in the state keys of one styles object',
    },
    messages: {
      preferLocalStateAlias:
        "'{{name}}' is used only in the state keys of one styles object. Declare it there as a local state alias, '{{alias}}': '…', and write '{{alias}}' in those keys.",
    },
    schema: [],
  },
  defaultOptions: [],
  create(context) {
    const ctx = new TastyContext(context);
    const candidates: Candidate[] = [];

    /**
     * The style object whose state map this reference is a key of, when
     * `@alias` can take its place there; `null` for any other reference.
     */
    function stateKeyStyles(
      reference: TSESTree.Node,
      value: string,
    ): TSESTree.ObjectExpression | null {
      let key = reference;
      const template = reference.parent;
      if (template?.type === 'TemplateLiteral') {
        const index = template.expressions.indexOf(
          reference as TSESTree.Expression,
        );
        if (
          index === -1 ||
          !isReplaceableInterpolation(template, index, value)
        ) {
          return null;
        }
        key = template;
      }

      const entry = key.parent;
      if (
        entry?.type !== 'Property' ||
        !entry.computed ||
        entry.key !== key ||
        entry.parent.type !== 'ObjectExpression'
      ) {
        return null;
      }

      const stateMap = entry.parent;
      let wrapped: TSESTree.Node = stateMap;
      while (wrapped.parent && unwrapExpression(wrapped.parent) === stateMap) {
        wrapped = wrapped.parent;
      }
      const property = wrapped.parent;
      if (
        property?.type !== 'Property' ||
        property.computed ||
        property.value !== wrapped ||
        property.parent.type !== 'ObjectExpression'
      ) {
        return null;
      }

      const styles = property.parent;
      return ctx.isStateMap(stateMap, property) && ctx.isStyleObject(styles)
        ? styles
        : null;
    }

    function check({ id, value }: Candidate): void {
      let scope: ReturnType<typeof context.sourceCode.getScope> | null =
        context.sourceCode.getScope(id);
      while (scope && !scope.set.has(id.name)) scope = scope.upper;
      const variable = scope?.set.get(id.name);
      if (variable?.defs.length !== 1 || variable.defs[0].name !== id) return;

      // Every use must be a state key, and all of them in one root object,
      // where a single alias serves them all: sub-elements see their root's
      // aliases, while another component or variant would need its own copy.
      let root: TSESTree.ObjectExpression | null = null;
      const holders: TSESTree.ObjectExpression[] = [];
      for (const reference of variable.references) {
        if (reference.identifier === id) continue;
        const styles = stateKeyStyles(reference.identifier, value);
        if (!styles) return;
        const styleRoot = ctx.getRootStyleObject(styles);
        if (root && styleRoot !== root) return;
        root = styleRoot;
        holders.push(styles);
      }
      if (!root) return;

      // A local alias shadows a global one of the same name, so a taken name
      // would change the other keys that use it.
      const taken = new Set([
        ...BUILT_IN_STATE_PREFIXES,
        ...ctx.config.states,
        ...holders.flatMap((styles) => ctx.getLocalStateAliases(styles)),
      ]);
      const base = aliasFromName(id.name);
      let alias = base;
      for (let n = 2; taken.has(alias); n++) alias = `${base}-${n}`;

      context.report({
        node: id,
        messageId: 'preferLocalStateAlias',
        data: { name: id.name, alias },
      });
    }

    return {
      ImportDeclaration(node) {
        ctx.trackImport(node);
      },
      VariableDeclarator(node) {
        if (
          node.id.type !== 'Identifier' ||
          node.parent.kind !== 'const' ||
          !node.init ||
          node.parent.parent?.type === 'ExportNamedDeclaration'
        ) {
          return;
        }
        const value = getStringValue(unwrapExpression(node.init));
        if (value === null || ['', '_'].includes(value.trim())) return;
        candidates.push({ id: node.id, value });
      },
      // Style objects are recognized by their imports, so check once all of
      // them are known.
      'Program:exit'() {
        for (const candidate of candidates) check(candidate);
      },
    };
  },
});
