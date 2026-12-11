import { resolve } from 'node:path';
import { RuleTester } from '@typescript-eslint/rule-tester';
import rule from './prefer-local-state-alias.js';

const tester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2024,
    sourceType: 'module',
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
});

// `states` there lists `@mobile`.
const withStates = resolve('test/fixtures/style-functions/component.ts');

const error = (name: string, alias: string, line?: number) => ({
  messageId: 'preferLocalStateAlias' as const,
  data: { name, alias },
  ...(line === undefined ? {} : { line }),
});

tester.run('prefer-local-state-alias', rule, {
  valid: [
    // Exported: other modules may use it.
    `
      import { tasty } from '@tenphi/tasty';
      export const MOVING = 'clear-text & .resizing';
      tasty({ styles: { fill: { '': false, [MOVING]: '#surface' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const MOVING = 'clear-text & .resizing';
      tasty({ styles: { fill: { '': false, [MOVING]: '#surface' } } });
      export { MOVING };
    `,
    // Also used outside state keys: as a prop, a value, in a type.
    `
      import { tasty } from '@tenphi/tasty';
      const COMPACT = '@(header, w < 888px)';
      const Tools = tasty({ styles: { display: { '': 'flex', [COMPACT]: 'contents' } } });
      const view = <Button collapseState={COMPACT} />;
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const MOVING = 'clear-text & .resizing';
      tasty({ styles: { fill: { '': false, [MOVING]: '#surface' }, $label: MOVING } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const MOVING = 'clear-text & .resizing';
      type Moving = typeof MOVING;
      tasty({ styles: { fill: { '': false, [MOVING]: '#surface' } } });
    `,
    // Shared by two components, or by styles and a variant: each would need
    // its own copy of the alias.
    `
      import { tasty } from '@tenphi/tasty';
      const COMPACT = '@(header, w < 888px)';
      const Grid = tasty({ styles: { gap: { '': '2x', [COMPACT]: '1x' } } });
      const Tools = tasty({ styles: { display: { '': 'flex', [COMPACT]: 'contents' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const LIT = 'hovered & .on';
      tasty({
        styles: { fill: { '': '#white', [LIT]: '#purple' } },
        variants: { danger: { fill: { '': '#white', [LIT]: '#danger' } } },
      });
    `,
    `
      import { mergeStyles } from '@tenphi/tasty';
      const LIT = 'hovered & .on';
      mergeStyles({ fill: { '': '#white', [LIT]: '#purple' } }, { color: { '': '#dark', [LIT]: '#white' } });
    `,
    // Not a plain string.
    `
      import { tasty } from '@tenphi/tasty';
      const COMPACT = '@(header, w < 888px)';
      export const Tools = tasty({ styles: { display: { '': 'flex', [COMPACT]: 'contents' } } });
      const WITH_SWITCH = \`center & \${COMPACT}\`;
      const Grid = tasty({ styles: { gap: { '': '2x', [WITH_SWITCH]: '1x' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const LEVEL = 2;
      const STATE = getState();
      tasty({ styles: { fill: { '': '#white', [LEVEL]: '#purple', [STATE]: '#dark' } } });
    `,
    // Not a const.
    `
      import { tasty } from '@tenphi/tasty';
      let LIT = 'hovered & .on';
      tasty({ styles: { fill: { '': '#white', [LIT]: '#purple' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      import { LIT } from './states';
      tasty({ styles: { fill: { '': '#white', [LIT]: '#purple' } } });
    `,
    // No value an alias could hold.
    `
      import { tasty } from '@tenphi/tasty';
      const DEFAULT = '';
      const FLOOR = '_';
      tasty({ styles: { fill: { [DEFAULT]: '#white', [FLOOR]: '#dark', hovered: '#purple' } } });
    `,
    // Not used at all.
    `
      import { tasty } from '@tenphi/tasty';
      const LIT = 'hovered & .on';
      tasty({ styles: { fill: '#white' } });
    `,
    // A computed key outside a state map: a property name, a sub-element.
    `
      import { tasty } from '@tenphi/tasty';
      const PROP = 'fill';
      tasty({ styles: { [PROP]: '#white' } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const PROP = 'fill';
      const FRAME = '50%';
      tasty({
        styles: {
          Title: { [PROP]: '#white' },
          '@keyframes': { pulse: { '0%': { opacity: 1 }, [FRAME]: { opacity: 0.5 } } },
        },
      });
    `,
    // Objects the plugin does not read as styles.
    `
      import { tasty } from '@tenphi/tasty';
      const NARROW = '@(editor, w < 400px)';
      const ROW_COLUMNS = { '': '1fr 1fr', [NARROW]: '1fr' };
      const view = <Grid columns={ROW_COLUMNS} />;
    `,
    `
      import { tasty } from 'unrelated';
      const LIT = 'hovered & .on';
      tasty({ styles: { fill: { '': '#white', [LIT]: '#purple' } } });
    `,
    `
      const LIT = 'hovered & .on';
      const lookup = { fill: { '': 1, [LIT]: 2 } };
    `,
    // An interpolation the alias could not replace as it is: '|' binds
    // tighter than '&', '!' tighter than both, and CSS functions hold no alias.
    `
      import { tasty } from '@tenphi/tasty';
      const LIT = 'hovered & .on';
      tasty({ styles: { fill: { '': '#white', [\`\${LIT} | focused\`]: '#purple' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const LIT = 'hovered & .on';
      tasty({ styles: { fill: { '': '#white', [\`!\${LIT}\`]: '#purple' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const EDGE = '[data-edge="top"]';
      tasty({ styles: { fill: { '': '#white', [\`:has(> \${EDGE})\`]: '#purple' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const DARK = 'theme=dark';
      tasty({ styles: { fill: { '': '#white', [\`@root(\${DARK})\`]: '#purple' } } });
    `,
    `
      import { tasty } from '@tenphi/tasty';
      const NAME = 'large';
      tasty({ styles: { fill: { '': '#white', [\`[data-size="\${NAME}"]\`]: '#purple' } } });
    `,
    // One use the alias can't take blocks the others.
    `
      import { tasty } from '@tenphi/tasty';
      const LIT = 'hovered & .on';
      tasty({ styles: { fill: { '': '#white', [LIT]: '#purple', [\`\${LIT} | focused\`]: '#dark' } } });
    `,
  ],
  invalid: [
    // The case that started it: three state maps of one tasty() call.
    {
      code: `
        import { tasty } from '@tenphi/tasty';
        const CLEAR_TEXT_MOVING = 'clear-text & (.react-draggable-dragging | .resizing)';
        const ChartWidgetContainer = tasty({
          styles: {
            height: '100%',
            radius: { '': '0.5r', [CLEAR_TEXT_MOVING]: '$widget-host-radius' },
            fill: { '': false, [CLEAR_TEXT_MOVING]: '#user-widget-bg' },
            shadow: { '': false, [CLEAR_TEXT_MOVING]: '$dialog-shadow' },
          },
        });
      `,
      errors: [
        {
          ...error('CLEAR_TEXT_MOVING', '@clear-text-moving', 3),
          column: 15,
        },
      ],
    },
    // camelCase names, `as const`, and a template literal with no interpolation.
    {
      code: `
        import { tasty } from '@tenphi/tasty';
        const clearTextMoving = 'clear-text & .resizing' as const;
        const litEdge = \`hovered & .on\`;
        tasty({ styles: { fill: { '': false, [clearTextMoving]: '#surface', [litEdge]: '#purple' } } });
      `,
      errors: [
        error('clearTextMoving', '@clear-text-moving'),
        error('litEdge', '@lit-edge'),
      ],
    },
    // Template keys whose interpolations sit in their own parentheses, in a
    // constant typed as Styles.
    {
      code: `
        import type { Styles } from '@tenphi/tasty';
        const TOP_EDGE_LIT = 'resizing-top | :has(> [data-edge="top"]:hover)';
        const LEFT_EDGE_LIT = 'resizing-left | :has(> [data-edge="left"]:hover)';
        const WINDOW_STYLES: Styles = {
          border: {
            '': '#border',
            [TOP_EDGE_LIT]: '#border, top #primary',
            [LEFT_EDGE_LIT]: '#border, left #primary',
            [\`(\${TOP_EDGE_LIT}) & (\${LEFT_EDGE_LIT})\`]: '#border, top left #primary',
          },
        };
      `,
      errors: [
        error('TOP_EDGE_LIT', '@top-edge-lit', 3),
        error('LEFT_EDGE_LIT', '@left-edge-lit', 4),
      ],
    },
    // A single term goes anywhere a term goes; a whole key is one unit.
    {
      code: `
        import { tasty } from '@tenphi/tasty';
        const NARROW = '@(card, w < 480px)';
        const SIZED = 'size^=large';
        const LIT = 'hovered & .on';
        tasty({
          styles: {
            gap: { '': '2x', [\`\${NARROW} & !compact\`]: '1x', [\`hovered | \${SIZED}\`]: '3x' },
            fill: { '': '#white', [\`\${LIT}\`]: '#purple' },
          },
        });
      `,
      errors: [
        error('NARROW', '@narrow', 3),
        error('SIZED', '@sized', 4),
        error('LIT', '@lit', 5),
      ],
    },
    // Sub-elements see their root's aliases.
    {
      code: `
        import { tasty } from '@tenphi/tasty';
        const LIT = 'hovered & .on';
        tasty({
          styles: {
            fill: { '': '#white', [LIT]: '#purple' },
            Title: { color: { '': '#dark', [LIT]: '#white' } },
          },
        });
      `,
      errors: [error('LIT', '@lit')],
    },
    // A render-scope constant in a styles prop, and in useGlobalStyles().
    {
      code: `
        import { tasty, useGlobalStyles } from '@tenphi/tasty';
        const Box = tasty({ styles: { fill: '#white' } });
        function Card() {
          const LIT = 'hovered & .on';
          useGlobalStyles('.card', { fill: { '': '#white', [GLOBAL_LIT]: '#purple' } });
          return <Box styles={{ fill: { '': '#white', [LIT]: '#purple' } }} />;
        }
        const GLOBAL_LIT = 'pressed';
      `,
      errors: [error('LIT', '@lit', 5), error('GLOBAL_LIT', '@global-lit', 9)],
    },
    // A name already taken is numbered: a local alias in view, a built-in.
    {
      code: `
        import { tasty } from '@tenphi/tasty';
        const LIT = 'hovered & .on';
        const MEDIA = 'printing';
        tasty({
          styles: {
            '@lit': 'pressed',
            fill: { '': '#white', [LIT]: '#purple', '@lit': '#dark', [MEDIA]: '#black' },
          },
        });
      `,
      errors: [error('LIT', '@lit-2'), error('MEDIA', '@media-2')],
    },
    // ...and an alias from the config's `states`.
    {
      code: `
        import { tasty } from '@tenphi/tasty';
        const MOBILE = 'narrow & !wide';
        tasty({ styles: { fill: { '': '#white', [MOBILE]: '#purple' } } });
      `,
      filename: withStates,
      errors: [error('MOBILE', '@mobile-2')],
    },
  ],
});
