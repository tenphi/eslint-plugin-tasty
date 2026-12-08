import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RuleTester } from '@typescript-eslint/rule-tester';
import rule from './prefer-shorthand-property.js';

/**
 * A project outside this repo with `@tenphi/tasty` at `version` installed, so
 * the rule sees that version rather than the one this repo develops against.
 * `null` installs no Tasty at all.
 */
function project(version: string | null): string {
  const root = mkdtempSync(join(tmpdir(), 'tasty-prefixed-'));
  writeFileSync(join(root, 'package.json'), '{}');
  if (version !== null) {
    const pkgDir = join(root, 'node_modules', '@tenphi', 'tasty');
    mkdirSync(pkgDir, { recursive: true });
    writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({ version }));
  }
  roots.push(root);
  return join(root, 'component.ts');
}

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

const emitsPrefix = project('3.19.5');
const newer = project('3.20.0');
const older = project('3.19.4');
const snapshot = project('0.0.0-snapshot.305ba6f');
const missing = project(null);

function styles(body: string, filename = emitsPrefix) {
  return {
    code: `
        import { tasty } from '@tenphi/tasty';
        tasty({ styles: { ${body} } });
      `,
    filename,
  };
}

const NONE = { native: '-webkit-user-select', property: 'userSelect' };

const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2024,
    sourceType: 'module',
  },
});

tester.run('prefer-shorthand-property: prefixed properties', rule, {
  valid: [
    styles("userSelect: 'none'"),
    // Before 3.19.5, `userSelect` emits no prefix, so Safari needs the key.
    styles("'-webkit-user-select': 'none'", older),
    styles("'-webkit-user-select': 'none', userSelect: 'none'", older),
    // A snapshot or an unknown Tasty proves nothing about the handler.
    styles("'-webkit-user-select': 'none'", snapshot),
    styles("'-webkit-user-select': 'none'", missing),
    // A capitalized key is a sub-element name in Tasty, not a property.
    styles("WebkitUserSelect: { color: '#text' }"),
  ],
  invalid: [
    {
      ...styles("display: 'flex', '-webkit-user-select': 'none'"),
      output: `
        import { tasty } from '@tenphi/tasty';
        tasty({ styles: { display: 'flex', userSelect: 'none' } });
      `,
      errors: [
        { messageId: 'preferUnprefixed', data: { ...NONE, conflict: '' } },
      ],
    },
    {
      ...styles("'-webkit-user-select': 'none'", newer),
      output: `
        import { tasty } from '@tenphi/tasty';
        tasty({ styles: { userSelect: 'none' } });
      `,
      errors: [{ messageId: 'preferUnprefixed' }],
    },
    // A state map moves with the key.
    {
      ...styles("'-webkit-user-select': { '': 'text', disabled: 'none' }"),
      output: `
        import { tasty } from '@tenphi/tasty';
        tasty({ styles: { userSelect: { '': 'text', disabled: 'none' } } });
      `,
      errors: [{ messageId: 'preferUnprefixed' }],
    },
    // Next to the same value, the prefixed key is a duplicate: remove it.
    {
      ...styles("userSelect: 'none', '-webkit-user-select': 'none'"),
      output: `
        import { tasty } from '@tenphi/tasty';
        tasty({ styles: { userSelect: 'none' } });
      `,
      errors: [
        { messageId: 'preferUnprefixed', data: { ...NONE, conflict: '' } },
      ],
    },
    {
      ...styles(
        "'-webkit-user-select': 'none', userSelect: 'none', display: 'flex'",
      ),
      output: `
        import { tasty } from '@tenphi/tasty';
        tasty({ styles: { userSelect: 'none', display: 'flex' } });
      `,
      errors: [{ messageId: 'preferUnprefixed' }],
    },
    // Different values conflict: reported, and left for the author.
    {
      ...styles("userSelect: 'text', '-webkit-user-select': 'none'"),
      output: null,
      errors: [
        {
          messageId: 'preferUnprefixed',
          data: {
            ...NONE,
            conflict:
              " 'userSelect' is also set here to a different value: keep the one you mean.",
          },
        },
      ],
    },
    // Sub-element styles are styles too.
    {
      ...styles("Label: { '-webkit-user-select': 'none' }"),
      output: `
        import { tasty } from '@tenphi/tasty';
        tasty({ styles: { Label: { userSelect: 'none' } } });
      `,
      errors: [{ messageId: 'preferUnprefixed' }],
    },
    // An extension layer over an imported base: the rename touches only this
    // key, so it is reported and fixed, unlike the longhand renames.
    {
      code: `
        import { tasty } from '@tenphi/tasty';
        import { Button } from '@uikit/button';
        tasty(Button, { styles: { '-webkit-user-select': 'none' } });
      `,
      filename: emitsPrefix,
      output: `
        import { tasty } from '@tenphi/tasty';
        import { Button } from '@uikit/button';
        tasty(Button, { styles: { userSelect: 'none' } });
      `,
      errors: [{ messageId: 'preferUnprefixed' }],
    },
  ],
});
