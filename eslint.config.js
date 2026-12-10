import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/**', 'release/**', 'dist/**', 'site/**', 'sites/**', 'templates/sites/**'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } },
    rules: { 'no-var': 'error', eqeqeq: ['error', 'always', { null: 'ignore' }], 'no-empty': ['error', { allowEmptyCatch: false }] },
  },
  { files: ['editor/**/*.js'], languageOptions: { globals: { ...globals.browser } } },
  { files: ['electron/**/*.cjs'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } } },
];
