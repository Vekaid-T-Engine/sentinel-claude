// Static analysis: correctness + DOM XSS sinks (Mozilla no-unsanitized) + security heuristics.
import js from '@eslint/js';
import globals from 'globals';
import noUnsanitized from 'eslint-plugin-no-unsanitized';
import security from 'eslint-plugin-security';

export default [
  { ignores: ['node_modules/**', 'evidence/**'] },
  js.configs.recommended,
  noUnsanitized.configs.recommended,
  security.configs.recommended,
  {
    files: ['js/**/*.js', 'sw.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser, ...globals.serviceworker } },
    rules: { 'no-implied-eval': 'error', 'no-new-func': 'error', 'no-script-url': 'error', 'no-console': ['warn', { allow: ['warn', 'error'] }] },
  },
  {
    files: ['scripts/**/*.mjs', 'scripts/**/*.cjs', 'tests/**/*.mjs', 'tests/**/*.cjs', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.node, ...globals.browser } },
  },
  { files: ['**/*.cjs'], languageOptions: { sourceType: 'commonjs' } },
];
