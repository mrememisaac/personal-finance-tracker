import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

const SLICES = ['accounts', 'auth', 'budget', 'dashboard', 'goals', 'reports', 'testing', 'transaction']

// Fitness function #1 — vertical-slice boundaries.
// A slice may import another slice only through its barrel (`../accounts`), never its
// internals. This rule exists because the prose version of it in VSA.md was violated
// by seven cross-slice deep imports without anyone noticing.
//
// `no-restricted-imports` matches the raw specifier, not the resolved path, so the
// patterns are generated per relative depth (a slice file may sit 1-4 levels deep).
const RELATIVE_DEPTHS = ['../', '../../', '../../../', '../../../../', '../../../../../']
const sliceBoundaryRules = SLICES.map((slice) => ({
  files: [`src/slices/${slice}/**/*.{ts,tsx}`],
  rules: {
    'no-restricted-imports': ['error', {
      patterns: SLICES
        .filter((other) => other !== slice)
        .flatMap((other) => RELATIVE_DEPTHS.map((prefix) => ({
          group: [`${prefix}${other}/*`],
          message: `Import the ${other} slice through its barrel: import … from '${prefix}${other}'.`,
        }))),
    }],
  },
}))

export default defineConfig([
  // `worker/` is a legacy Workers Sites entry point: not referenced by wrangler.toml or
  // any tsconfig, and its dependency (@cloudflare/kv-asset-handler) is not installed.
  globalIgnores(['dist', 'worker', 'coverage']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // `const { omitMe, ...rest } = obj` is a deliberate omit; unused catch bindings are
      // written as `catch {}`. Both would otherwise read as dead code.
      '@typescript-eslint/no-unused-vars': ['error', {
        ignoreRestSiblings: true,
        argsIgnorePattern: '^_',
        caughtErrors: 'none',
      }],
    },
  },
  {
    // chart.js callback parameters are per-chart-type generics (line/bar pass an object,
    // pie passes a number). Typing them precisely needs a chart-type parameter on every
    // formatter for no runtime benefit; the exception is confined to this one file.
    files: ['src/slices/reports/components/ChartsSection.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    // Provider modules intentionally export their consumer hook alongside the provider
    // (`useAppContext`, `useAccessibility`). Splitting them into sibling files touches
    // every importer, so it is tracked as part of the Phase 3 service/DI consolidation.
    files: [
      'src/shared/context/AppContext.tsx',
      'src/shared/components/AccessibilityProvider.tsx',
      'src/slices/auth/AuthContext.tsx',
    ],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
  {
    // Test doubles, jsdom polyfills and the in-app QA harness legitimately need `any`
    // and deliberately-unused locals. Production code keeps both rules enforced.
    files: ['**/*.test.{ts,tsx}', 'test/**/*.ts', 'src/test/**/*.ts', 'src/slices/testing/**/*.ts'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
    },
  },
  ...sliceBoundaryRules,
])
