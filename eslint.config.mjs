import js from '@eslint/js';
import ts from 'typescript-eslint';
import security from 'eslint-plugin-security';
import { fixupPluginRules } from '@eslint/compat';
export default ts.config(js.configs.recommended, ...ts.configs.recommended, {
  plugins: { security: fixupPluginRules(security) }, rules: security.configs.recommended.rules
}, {
  files: ['src/**/*.ts'],
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    // Parser arrays and editor positions are indexed by numeric offsets, not user property names.
    'security/detect-object-injection': 'off'
  }
});
