import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // `({ node, ...props }) => <p {...props} />` drops react-markdown's `node`
      // prop on purpose so it isn't passed to the DOM.
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    },
  },
  {
    // Context modules export their provider and its hook (useAuth, useNotify)
    // together by design; editing one just triggers a full reload in dev.
    files: ['src/context/**/*.{js,jsx}'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
])
