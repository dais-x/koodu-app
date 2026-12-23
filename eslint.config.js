import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';

export default [
  {
    ignores: [
      '.svelte-kit/**',
      'build/**',
      'build-native/**',
      'android/**',
      'artifacts/**',
      'node_modules/**',
      'supabase/**'
    ]
  },
  js.configs.recommended,
  ...svelte.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
        $state: 'readonly',
        $derived: 'readonly',
        $effect: 'readonly',
        $props: 'readonly',
        $bindable: 'readonly',
        $inspect: 'readonly',
        $untrack: 'readonly',
        $host: 'readonly'
      }
    },
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-empty': ['error', { allowEmptyCatch: true }],
      // Plain class stores intentionally keep non-reactive Sets, Dates and URLs for bookkeeping.
      'svelte/prefer-svelte-reactivity': 'off'
    }
  },
  {
    files: ['**/*.svelte'],
    languageOptions: {
      globals: globals.browser
    }
  },
  {
    files: [
      'scripts/**/*.mjs',
      'tests/**/*.mjs',
      'vite.config.js',
      'svelte.config.js',
      'eslint.config.js',
      'vitest.config.js'
    ],
    languageOptions: {
      globals: globals.node
    }
  }
];
