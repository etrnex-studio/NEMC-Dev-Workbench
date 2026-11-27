import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import type { ReviewFinding, ReviewResult } from '../../../../../../../shared/dto/review'
import enUS from '../../../../../i18n/locales/en-US'
import zhCN from '../../../../../i18n/locales/zh-CN'
import {
  countFindings,
  findingMessage,
  gapText,
  groupByStage,
  locationText,
  reportText,
  translator,
  type Translator
} from './review-findings'

const finding = (over: Partial<ReviewFinding>): ReviewFinding => ({
  rule: 'mcp-file',
  stage: 'archive',
  severity: 'warning',
  code: 36,
  file: null,
  projectFile: null,
  line: null,
  column: null,
  params: {},
  gap: null,
  ...over
})

const result = (findings: ReviewFinding[]): ReviewResult => ({
  projectId: 'p1',
  finishedAt: 0,
  durationMs: 1200,
  recognized: { behavior: 1, resource: 1, world: false },
  files: 10,
  bytes: 2048,
  python: {
    state: 'ran',
    reason: null,
    pythonVersion: '2.7.18',
    pylintVersion: '1.9.5',
    sdkVersion: '3.10.0',
    files: 1
  },
  findings,
  firstFailing: null
})

const i18nOf = (locale: 'zh-CN' | 'en-US'): Translator =>
  translator(
    createI18n({ legacy: false, locale, messages: { 'zh-CN': zhCN, 'en-US': enUS } }).global
  )

/** 规则 ID 与参数，覆盖每条规则与每个子键（docs/internal/plans/review.md §4）。 */
const RULES: readonly [string, Record<string, string | number>][] = [
  ['name-non-ascii', { name: '中文.json' }],
  ['mcp-file', {}],
  ['type-folder-missing', { pack: 'bp', kind: 'behavior', folder: 'entities' }],
  ['type-folder-missing', { pack: 'rp', kind: 'resource', folder: 'textures' }],
  ['unrecognized-folder', { folder: 'misc' }],
  ['resource-has-entities', { pack: 'rp' }],
  ['root-extra-files', { name: 'readme.txt' }],
  ['resource-pack-folder', { pack: 'bp' }],
  ['world-root', { count: 2 }],
  ['world-file-missing', { name: 'level.dat' }],
  ['level-dat-unreadable', {}],
  ['addon-has-level', {}],
  ['structures-depth', { depth: 3 }],
  ['manifest-missing', { pack: 'bp' }],
  ['min-engine-version', { pack: 'bp', version: '' }],
  ['min-engine-version', { pack: 'bp', version: '1.16.0' }],
  ['manifest-encoding', { pack: 'bp', problem: 'encoding' }],
  ['manifest-encoding', { pack: 'bp', problem: 'comment' }],
  ...['missing', 'version', 'type', 'unknown'].map((problem): [string, Record<string, string>] => [
    'pack-list-mismatch',
    { list: 'world_behavior_packs.json', uuid: 'u', problem }
  ]),
  ['json-encoding', {}],
  ['json-parse', { message: 'Unexpected token' }],
  ['json-parse', { message: '' }],
  ...['bom', 'comment', 'trailing-comma'].map((problem): [string, Record<string, string>] => [
    'json-nonstandard',
    { problem }
  ]),
  ['json-numeric-key', { key: 'minecraft:1' }],
  ['player-render-controllers', { count: 2 }],
  ['audio-not-ogg', { ext: 'mp3' }],
  ['ogg-bitrate', { kbps: 160 }],
  ['glyph-size', { width: 128, height: 128 }],
  ['sapi', { what: 'module', name: 'bp' }],
  ['sapi', { what: 'dependency', name: 'minecraft/server' }],
  ['sapi', { what: 'js', name: 'main.js' }],
  ['editor-leftover', { name: 'studio.json' }],
  ['repeated-chars', { name: 'aaaaaaa', kind: 'identifier' }],
  ['repeated-chars', { name: 'aaaaaaa.py', kind: 'file' }],
  ['syntax', { message: 'invalid syntax' }],
  ['script-unchecked', { reason: 'path_encoding' }],
  ['script-unchecked', { reason: 'IOError' }],
  ['forbidden-call', { name: '__import__' }],
  ['not-whitelisted', { module: 'pprint' }],
  ['pylint', { messageId: 'E0401', symbol: 'import-error', message: "Unable to import 'x'" }]
]

/** 只用来选子键、不出现在文案里的参数；script-unchecked 的 reason 为 path_encoding 时也是。 */
const SELECTORS = new Set(['kind', 'problem', 'what'])
const selects = (name: string, value: unknown): boolean =>
  SELECTORS.has(name) || (name === 'reason' && value === 'path_encoding')

describe('groupByStage', () => {
  const list = [
    finding({ stage: 'python', severity: 'warning', rule: 'a' }),
    finding({ stage: 'python', severity: 'error', rule: 'b' }),
    finding({ stage: 'archive', severity: 'warning', rule: 'c' })
  ]

  it('按固定的阶段顺序列出全部阶段，组内错误在前，计数不受筛选影响', () => {
    const groups = groupByStage(list, 'all')
    expect(groups.map((g) => g.stage)).toEqual([
      'archive',
      'packs',
      'structure',
      'manifest',
      'json',
      'content',
      'python'
    ])
    const python = groups[6]
    expect(python?.findings.map((f) => f.rule)).toEqual(['b', 'a'])
    expect(groupByStage(list, 'error')[6]).toMatchObject({
      findings: [{ rule: 'b' }],
      counts: { error: 1, warning: 1 }
    })
    expect(groupByStage(list, 'error')[0]?.findings).toEqual([])
  })

  it('统计错误与警告', () => {
    expect(countFindings(list)).toEqual({ error: 1, warning: 2 })
  })
})

describe('locationText', () => {
  it('优先用项目内路径，带行号', () => {
    expect(locationText(finding({ file: 'a/b.py', projectFile: 'x/a/b.py', line: 3 }))).toBe(
      'x/a/b.py:3'
    )
    expect(locationText(finding({ file: 'a/b.json' }))).toBe('a/b.json')
    expect(locationText(finding({}))).toBeNull()
  })
})

describe('findingMessage', () => {
  it('每条规则与子键在两种语言里都有文案，参数都填进去', () => {
    for (const locale of ['zh-CN', 'en-US'] as const) {
      const tr = i18nOf(locale)
      for (const [rule, params] of RULES) {
        const text = findingMessage(finding({ rule, params }), tr)
        expect(text, `${locale} ${rule}`).not.toContain('review.rules')
        expect(text, `${locale} ${rule}`).not.toMatch(/[{}]/)
        // kind、problem、what 只用来选子键，不出现在文案里
        for (const [name, value] of Object.entries(params)) {
          if (value !== '' && !selects(name, value)) expect(text).toContain(String(value))
        }
      }
    }
  })

  it('pylint 显示编号与原文', () => {
    const [, params] = RULES[RULES.length - 1] ?? ['', {}]
    expect(findingMessage(finding({ rule: 'pylint', params }), i18nOf('zh-CN'))).toBe(
      "E0401 import-error：Unable to import 'x'"
    )
  })

  it('不认识的规则显示规则 ID 与参数', () => {
    const tr = i18nOf('zh-CN')
    expect(findingMessage(finding({ rule: 'future-rule', params: { a: 1 } }), tr)).toBe(
      'future-rule (a=1)'
    )
    expect(findingMessage(finding({ rule: 'constructor' }), tr)).toBe('constructor')
  })
})

describe('gapText', () => {
  it('差异表条目给出说明与建议写法，不认识的只给通用说明', () => {
    const tr = i18nOf('zh-CN')
    for (const gap of ['component', 'ui-controls', 'view-binder', 'missing-module', 'md5']) {
      const text = gapText(gap, tr)
      expect(text.explain).not.toContain('review.gaps')
      expect(text.suggest).not.toContain('review.gaps')
    }
    expect(gapText('md5', tr).suggest).toContain('hashlib')
    expect(gapText('nope', tr)).toEqual({
      explain: tr.t('review.result.gapUnknown'),
      suggest: null
    })
  })
})

describe('reportText', () => {
  const labels = {
    head: ['标题'],
    empty: '没有问题',
    stage: (s: string) => `阶段 ${s}`,
    severity: (s: string) => (s === 'error' ? '错误' : '警告'),
    code: (c: number) => `错误码 ${c}`,
    message: (f: ReviewFinding) => `说明 ${f.rule}`
  }

  it('按阶段分段，每条一行：等级、错误码、位置与说明', () => {
    const text = reportText(
      result([
        finding({
          stage: 'python',
          severity: 'error',
          code: 18,
          rule: 'pylint',
          file: 'a.py',
          line: 2
        }),
        finding({ stage: 'archive', code: null, rule: 'x' })
      ]),
      labels
    )
    expect(text).toBe(
      [
        '标题',
        '',
        '[阶段 archive]',
        '警告  说明 x',
        '',
        '[阶段 python]',
        '错误  错误码 18  a.py:2  说明 pylint'
      ].join('\n')
    )
  })

  it('没有条目时写明没有问题', () => {
    expect(reportText(result([]), labels)).toBe('标题\n\n没有问题')
  })
})
