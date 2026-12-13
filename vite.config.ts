import { fileURLToPath } from 'node:url';

import { defineConfig, lazyPlugins } from 'vite-plus';

import fmt from './.oxfmtrc.json' with { type: 'json' };

export default defineConfig({
  // WxtVitest is async and pulls in the full WXT runtime — only load it for
  // Vite/Vitest commands, not for vp lint / fmt / check metadata reads.
  plugins: lazyPlugins(async () => {
    const { WxtVitest } = await import('wxt/testing/vitest-plugin');
    return WxtVitest();
  }),
  lint: {
    plugins: ['oxc', 'typescript', 'unicorn', 'react', 'react-perf', 'import', 'promise'],

    categories: {
      correctness: 'error',
      suspicious: 'warn',
    },

    env: {
      browser: true,
    },

    globals: {
      defineContentScript: 'readonly',
    },

    settings: {
      react: {
        version: '19.2.5',
      },
    },

    ignorePatterns: [
      '.output',
      '.wxt',
      'dist',
      'node_modules',
      'test-results',
      'playwright-report',
      'blob-report',
    ],

    jsPlugins: ['@e18e/eslint-plugin'],
    rules: {
      'eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'typescript/no-explicit-any': 'error',
      'eslint/no-debugger': 'error',

      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'react/react-in-jsx-scope': 'off',

      'promise/catch-or-return': 'error',
      'promise/always-return': 'off',

      'import/no-unassigned-import': 'off',
      'import/default': 'off',

      'unicorn/consistent-function-scoping': 'off',

      'e18e/prefer-array-at': 'error',
      'e18e/prefer-array-fill': 'error',
      'e18e/prefer-includes': 'error',
      'e18e/prefer-array-to-reversed': 'error',
      'e18e/prefer-array-to-sorted': 'error',
      'e18e/prefer-array-to-spliced': 'error',
      'e18e/prefer-nullish-coalescing': 'error',
      'e18e/prefer-object-has-own': 'error',
      'e18e/prefer-spread-syntax': 'error',
      'e18e/prefer-url-canparse': 'error',
      'e18e/prefer-array-from-map': 'error',
      'e18e/prefer-timer-args': 'error',
      'e18e/prefer-date-now': 'error',
      'e18e/prefer-regex-test': 'error',
      'e18e/prefer-array-some': 'error',
      'e18e/prefer-static-regex': 'error',
      'e18e/prefer-string-fromcharcode': 'error',
    },

    overrides: [
      {
        files: ['wxt.config.ts', 'vite.config.ts', 'playwright.config.ts', 'e2e/**/*.{ts,tsx}'],
        env: { node: true },
      },
      {
        // Playwright fixtures use `async ({}, use) =>` / a `use` callback — not React hooks.
        files: ['e2e/**/*.{ts,tsx}'],
        rules: {
          'eslint/no-empty-pattern': 'off',
          'react-hooks/rules-of-hooks': 'off',
        },
      },
      {
        files: ['**/*.{jsx,tsx}'],
        rules: {
          'typescript/consistent-return': 'off',
        },
      },
    ],
  },
  fmt,
  test: {
    include: ['src/**/*.test.ts'],
    setupFiles: ['src/test/setup.ts'],
    // WxtVitest also configures `@` from wxt.config; keep an explicit alias so
    // resolution stays stable if the plugin is skipped outside Vite commands.
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  staged: {
    '*.{ts,tsx,js,jsx,mjs,cjs}': ['vp lint --fix', 'vp fmt --no-error-on-unmatched-pattern'],
    '*.{json,css,md}': 'vp fmt --no-error-on-unmatched-pattern',
  },
});
