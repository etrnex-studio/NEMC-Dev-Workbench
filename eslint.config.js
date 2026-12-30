import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import js from '@eslint/js'
import pluginVue from 'eslint-plugin-vue'
import prettier from 'eslint-config-prettier/flat'
import globals from 'globals'
import { defineConfigWithVueTs, vueTsConfigs } from '@vue/eslint-config-typescript'

const SIZE_EXEMPTIONS_FILE = resolve(import.meta.dirname, 'tools/lint/size-exemptions.json')
const HARD_MAX_LINES = 650

function loadSizeExemptionConfigs() {
  if (!existsSync(SIZE_EXEMPTIONS_FILE)) return []
  const raw = JSON.parse(readFileSync(SIZE_EXEMPTIONS_FILE, 'utf8'))
  if (!Array.isArray(raw)) return []
  return raw
    .filter((entry) => typeof entry?.path === 'string' && Number.isInteger(entry?.maxLines))
    .map((entry) => ({
      name: `workbench/size-exemption:${entry.path}`,
      files: [entry.path],
      rules: {
        'max-lines': [
          'error',
          {
            max: Math.min(HARD_MAX_LINES, entry.maxLines),
            skipBlankLines: true,
            skipComments: true
          }
        ]
      }
    }))
}

export default defineConfigWithVueTs(
  {
    name: 'workbench/ignores',
    ignores: [
      '**/node_modules/**',
      '**/out/**',
      '**/dist/**',
      '**/release/**',
      '**/coverage/**',
      '**/*.gen.ts'
    ]
  },
  {
    name: 'workbench/files',
    files: ['**/*.{ts,mts,cts,vue,js,mjs,cjs}']
  },
  js.configs.recommended,
  pluginVue.configs['flat/recommended'],
  vueTsConfigs.recommended,
  {
    name: 'workbench/node-scripts',
    files: [
      '**/*.{js,mjs,cjs}',
      'tools/**',
      'apps/desktop/src/main/**',
      'apps/desktop/scripts/**',
      'apps/desktop/electron.vite.config.ts'
    ],
    languageOptions: {
      globals: globals.node
    }
  },
  {
    name: 'workbench/commonjs',
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
    rules: { '@typescript-eslint/no-require-imports': 'off' }
  },
  {
    name: 'workbench/renderer',
    files: ['apps/desktop/src/renderer/**'],
    languageOptions: {
      globals: globals.browser
    }
  },
  {
    name: 'workbench/rules',
    rules: {
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
      ]
    }
  },
  {
    // 规模与复杂度上限：docs/conventions/engineering.md §5
    name: 'workbench/size',
    files: ['**/*.{ts,vue,js,mjs,cjs}'],
    ignores: ['**/*.test.ts'],
    rules: {
      'max-lines': ['error', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 60, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 12],
      'max-params': ['error', 3],
      'max-depth': ['error', 3]
    }
  },
  {
    name: 'workbench/size-vue',
    files: ['**/*.vue'],
    rules: {
      'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }]
    }
  },
  {
    name: 'workbench/size-locales',
    files: ['apps/desktop/src/renderer/src/i18n/locales/**/*.ts'],
    rules: {
      'max-lines': 'off'
    }
  },
  ...loadSizeExemptionConfigs(),
  {
    // 界面文本必须经由 i18n：docs/conventions/engineering.md §10
    name: 'workbench/i18n',
    files: ['apps/desktop/src/renderer/**/*.vue'],
    rules: {
      'vue/no-bare-strings-in-template': 'error'
    }
  },
  {
    name: 'workbench/tools',
    files: ['tools/**'],
    rules: {
      'no-console': 'off'
    }
  },
  prettier
)
