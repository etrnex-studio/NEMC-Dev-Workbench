import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { pythonFindings } from './findings'
import { gapOf, STUB_FIXES } from './gaps'
import { launcherConfig, readLauncherOutput, type LauncherOutput } from './launcher'
import { importRoots, isCustomModule, whitelisted, WHITELIST_SIZE } from './whitelist'

describe('白名单', () => {
  it('456 项，不含 os', () => {
    expect(WHITELIST_SIZE).toBe(456)
    expect(whitelisted('os')).toBe(false)
  })

  it('表中的模块、表中某项的上级包、from M import n 时的 M.n 都算在表里', () => {
    expect(whitelisted('mod.client.extraClientApi')).toBe(true)
    expect(whitelisted('client.extraClientApi')).toBe(true)
    expect(whitelisted('mod.client')).toBe(true)
    expect(whitelisted('mod.client.ui', ['viewBinder'])).toBe(true)
    expect(whitelisted('json')).toBe(true)
    expect(whitelisted('pprint')).toBe(false)
    expect(whitelisted('os.path')).toBe(false)
  })

  it('自定义模块：相对导入、同目录、从包根目录与 Python 包形式的包目录的上级目录解析', () => {
    const files = new Set([
      'bp/__init__.py',
      'bp/scripts/__init__.py',
      'bp/scripts/a.py',
      'bp/scripts/b.py',
      'bp/tools/helper.py'
    ])
    const scope = { files, roots: importRoots(files, ['bp']) }
    expect(scope.roots).toEqual(['bp', ''])
    const ref = (module: string, level = 0) => ({ module, names: [], level })
    expect(isCustomModule(scope, 'bp/scripts/a.py', ref('b'))).toBe(true)
    expect(isCustomModule(scope, 'bp/scripts/a.py', ref('scripts.b'))).toBe(true)
    expect(isCustomModule(scope, 'bp/scripts/a.py', ref('bp.scripts.b'))).toBe(true)
    expect(isCustomModule(scope, 'bp/scripts/a.py', ref('', 1))).toBe(true)
    expect(isCustomModule(scope, 'bp/scripts/a.py', ref('tools'))).toBe(false)
    expect(isCustomModule(scope, 'bp/scripts/a.py', ref('pprint'))).toBe(false)
  })
})

describe('差异表', () => {
  it('按模块根命中条目；相对写法等同 mod. 写法', () => {
    expect(gapOf('mod.server.component.actorPushableCompServer')).toBe('component')
    expect(gapOf('client.component')).toBe('component')
    expect(gapOf('mod.client.ui.controls.buttonUIControl')).toBe('ui-controls')
    expect(gapOf('mod.client.ui.viewBinder')).toBe('view-binder')
    expect(gapOf('mod.common.system.baseSystem')).toBe('missing-module')
    expect(gapOf('_md5')).toBe('md5')
    expect(gapOf('builtin_modules._inspect')).toBe('missing-module')
    expect(gapOf('client.ui.miniMapBaseScreen')).toBe('missing-module')
    expect(gapOf('mod.client.extraClientApi')).toBeNull()
    expect(gapOf('mod.client.componentX')).toBeNull()
  })

  it('存根修正：隐藏 13 个根，补 15 个根的空模块，_md5 补 E0401', () => {
    expect(STUB_FIXES.hide).toHaveLength(13)
    const roots = STUB_FIXES.add.filter(
      (m) => !STUB_FIXES.add.some((other) => m !== other && m.startsWith(`${other}.`))
    )
    expect(roots).toHaveLength(15)
    expect(STUB_FIXES.unresolvable).toEqual(['_md5'])
    expect(STUB_FIXES.append['mod_log']).toContain('engine_logger')
  })
})

describe('启动脚本的配置与输出', () => {
  it('配置：包内路径换成磁盘路径；不要求 pylint 时为 null', () => {
    const root = join('C:', 'tmp', 'unpacked')
    const config = launcherConfig({
      root,
      scripts: ['bp/scripts/a.py'],
      roots: ['bp'],
      output: 'out.json',
      stubs: 'stubs',
      pylint: false
    })
    expect(config.files).toEqual([join(root, 'bp', 'scripts', 'a.py')])
    expect(config.roots).toEqual([join(root, 'bp')])
    expect(config.names).toEqual({ forbidden: ['__import__', 'exec', 'eval'], repeat: 6 })
    expect(config.pylint).toBeNull()
  })

  it('输出：文件数不一致或不是对象时为 null；未知字段与错误类型取默认值', () => {
    expect(readLauncherOutput(null, 0)).toBeNull()
    expect(readLauncherOutput({ files: [] }, 1)).toBeNull()
    const output = readLauncherOutput(
      {
        python: '2.7.18',
        files: [{ syntax: null, names: [{ name: 'eval', line: 'x' }], imports: 'bad', extra: 1 }],
        lint: { state: 'ran', messages: [{ file: 3, messageId: 'E0401' }] }
      },
      1
    )
    expect(output?.files[0]?.names).toEqual([
      { name: 'eval', line: 0, column: 0, reason: 'repeated' }
    ])
    expect(output?.files[0]?.imports).toEqual([])
    expect(output?.lint).toEqual({ state: 'ran', error: null, messages: [] })
  })
})

const emptyFile = { error: null, syntax: null, names: [], imports: [] }

function output(partial: Partial<LauncherOutput>): LauncherOutput {
  return {
    python: '2.7.18',
    pylint: '1.9.5',
    astroid: '1.6.6',
    files: [emptyFile],
    lint: { state: 'ran', error: null, messages: [] },
    ...partial
  }
}

describe('启动脚本的输出 → 结果', () => {
  const scope = { files: new Set(['bp/a.py', 'bp/util.py']), roots: ['bp'] }
  const scripts = ['bp/a.py']

  it('语法错误的文件只报语法', () => {
    const findings = pythonFindings({
      scripts,
      scope,
      output: output({
        files: [{ ...emptyFile, syntax: { line: 2, column: 4, message: 'invalid syntax' } }]
      })
    })
    expect(findings.map((f) => [f.rule, f.severity, f.code, f.line])).toEqual([
      ['syntax', 'error', 8, 2]
    ])
  })

  it('没能检查的文件各报一条警告，不静默跳过', () => {
    const findings = pythonFindings({
      scripts,
      scope,
      output: output({ files: [{ ...emptyFile, error: 'path_encoding' }] })
    })
    expect(findings.map((f) => [f.rule, f.severity, f.params])).toEqual([
      ['script-unchecked', 'warning', { reason: 'path_encoding' }]
    ])
  })

  it('禁用的名字按名字分级；白名单外的导入为警告，自定义模块不报', () => {
    const findings = pythonFindings({
      scripts,
      scope,
      output: output({
        files: [
          {
            ...emptyFile,
            names: [
              { name: '__import__', line: 1, column: 0, reason: 'forbidden' },
              { name: 'eval', line: 2, column: 0, reason: 'forbidden' },
              { name: 'xxxxxxx', line: 3, column: 0, reason: 'repeated' }
            ],
            imports: [
              { module: 'os', names: [], level: 0, line: 4, column: 0 },
              { module: 'util', names: [], level: 0, line: 5, column: 0 },
              { module: 'mod.client.extraClientApi', names: [], level: 0, line: 6, column: 0 }
            ]
          }
        ]
      })
    })
    expect(findings.map((f) => [f.rule, f.severity, f.params])).toEqual([
      ['forbidden-call', 'error', { name: '__import__' }],
      ['forbidden-call', 'warning', { name: 'eval' }],
      ['repeated-chars', 'warning', { name: 'xxxxxxx', kind: 'identifier' }],
      ['not-whitelisted', 'warning', { module: 'os' }]
    ])
  })

  it('pylint：机审报过的消息为错误，其余为警告；导入类消息标出差异条目', () => {
    const message = (messageId: string, text: string) => ({
      file: 0,
      line: 3,
      column: 0,
      messageId,
      symbol: 's',
      message: text
    })
    const findings = pythonFindings({
      scripts,
      scope,
      output: output({
        lint: {
          state: 'ran',
          error: null,
          messages: [
            message('E0611', "No name 'viewBinder' in module 'mod.client.ui'"),
            message('E0401', "Unable to import 'client.component.x'"),
            message('E0401', "Unable to import '_md5'"),
            message('E1120', 'No value for argument')
          ]
        }
      })
    })
    expect(findings.map((f) => [f.severity, f.gap, f.params['messageId']])).toEqual([
      ['error', 'view-binder', 'E0611'],
      ['error', 'component', 'E0401'],
      ['error', 'md5', 'E0401'],
      ['warning', null, 'E1120']
    ])
  })
})
