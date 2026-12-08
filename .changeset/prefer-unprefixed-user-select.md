---
'@tenphi/eslint-plugin-tasty': minor
---

`prefer-shorthand-property` reports `'-webkit-user-select'` and fixes it to `userSelect` when the installed `@tenphi/tasty` is 3.19.5 or later, which emits the prefixed property itself. Next to `userSelect` with the same value, the fix removes the prefixed key.
