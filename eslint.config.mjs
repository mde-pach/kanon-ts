// typescript-eslint's strict, type-checked rules, on every TypeScript file of these packages.
import eslint from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/', '**/node_modules/', 'core/', 'target/', '.samples/', '.kanon/', '.vitepress/', 'packages/core/index.*', 'packages/core/browser.js'] },
  eslint.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: { allowDefaultProject: ['*.mjs', 'scripts/*.mjs', 'packages/*/*.js'] }, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    rules: {
      // Numbers read naturally in messages; a one-line arrow may call a function that returns nothing.
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    },
  },
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { globals: globals.node },
  },
);
