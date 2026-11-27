import { describe, expect, it } from 'vitest'
import { plainTokens, tokenize, withHits } from './log-tokens'

const kinds = (text: string) => tokenize(text).map((t) => `${t.kind}:${t.text}`)

describe('日志着色', () => {
  it('时间戳、级别与紧跟的来源标签、其他标签', () => {
    expect(kinds('[2026-11-26 04:17:29,082] [INFO][Developer] readStudio recv close:9')).toEqual([
      'stamp:[2026-11-26 04:17:29,082] ',
      'lv-info:[INFO]',
      'lv-info:[Developer]',
      'text: readStudio recv close:',
      'number:9'
    ])
    expect(kinds('[Python] [2026-11-26 04:34:02,401] [INFO] gameserver_connect 0 start')).toEqual([
      'tag:[Python] ',
      'stamp:[2026-11-26 04:34:02,401] ',
      'lv-info:[INFO]',
      'text: gameserver_connect ',
      'number:0',
      'text: start'
    ])
    expect(kinds('[py_memory_preload][1795637850657] gray')).toEqual([
      'tag:[py_memory_preload]',
      'tag:[1795637850657]',
      'text: gray'
    ])
  })

  it('字符串、对象表示与数字', () => {
    expect(kinds("dict {'-4294967295': <server.Entity object at 0x0000165F>}")).toEqual([
      'text:dict {',
      "string:'-4294967295'",
      'text:: ',
      'repr:<server.Entity object at 0x0000165F>',
      'text:}'
    ])
  })

  it('查找命中跨段切开，关闭着色时只分出时间戳', () => {
    const segments = withHits(tokenize('[WARN] count 12'), [[9, 14]])
    expect(segments.map((s) => [s.kind, s.text, s.hit])).toEqual([
      ['lv-warn', '[WARN]', false],
      ['text', ' co', false],
      ['text', 'unt ', true],
      ['number', '1', true],
      ['number', '2', false]
    ])
    expect(plainTokens('[2026-11-26 04:17:29,082] hi').map((t) => t.kind)).toEqual([
      'stamp',
      'text'
    ])
  })
})

describe('Traceback 位置', () => {
  it('着色与不着色时都分出可点击的位置', () => {
    const line = '[Python]   File "MEIScripts/mod_main.py", line 42, in OnTick'
    const link = { kind: 'link', ref: { file: 'MEIScripts/mod_main.py', line: 42 } }
    expect(tokenize(line).find((t) => t.kind === 'link')).toMatchObject(link)
    expect(plainTokens(line).find((t) => t.kind === 'link')).toMatchObject(link)
    expect(
      plainTokens(line)
        .map((t) => t.text)
        .join('')
    ).toBe(line)
  })
})
