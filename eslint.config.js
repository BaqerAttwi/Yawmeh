import globals from 'globals';

export default [
  {
    files: ['client/src/**/*.{js,jsx}', 'server/src/**/*.js'],
    rules: { 'no-undef': 'error', 'no-shadow': 'error' },
  },
  {
    files: ['client/src/**/*.{js,jsx}'],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
  },
  {
    files: ['server/src/**/*.js'],
    languageOptions: { globals: globals.nodeBuiltin },
  },
];
