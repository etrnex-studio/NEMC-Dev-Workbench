/**
 * 只读 JS 对象字面量的解析器：字符串、数字、布尔（含 !0、!1）、null、undefined、对象与数组。
 * 用于从文档站的 app.js 中取出站点数据，遇到其他写法（函数、变量引用等）直接失败，不执行任何代码。
 */
const ESCAPES: Readonly<Record<string, string>> = {
  n: '\n',
  r: '\r',
  t: '\t',
  b: '\b',
  f: '\f',
  v: '\v',
  '0': '\0'
}
const IDENT = /[A-Za-z_$][\w$]*/y
const NUMBER = /-?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y
const WORDS: Readonly<Record<string, unknown>> = { true: true, false: false, null: null }

export class LiteralError extends Error {}

class Reader {
  i: number
  constructor(
    readonly s: string,
    start: number
  ) {
    this.i = start
  }

  fail(what: string): never {
    throw new LiteralError(`${what}（位置 ${this.i}）`)
  }

  skip(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i] ?? '')) this.i += 1
  }

  match(re: RegExp): string | null {
    re.lastIndex = this.i
    const m = re.exec(this.s)
    if (!m) return null
    this.i = re.lastIndex
    return m[0]
  }

  value(): unknown {
    this.skip()
    const c = this.s[this.i]
    if (c === '{') return this.object()
    if (c === '[') return this.array()
    if (c === '"' || c === "'" || c === '`') return this.string(c)
    if (c === '!') return this.bang()
    if (this.s.startsWith('void 0', this.i)) return void (this.i += 6)
    const number = this.match(NUMBER)
    if (number !== null) return Number(number)
    return this.word()
  }

  word(): unknown {
    const word = this.match(IDENT)
    if (word === 'undefined') return undefined
    if (word !== null && word in WORDS) return WORDS[word]
    return this.fail(`不支持的写法 ${word ?? this.s[this.i] ?? '结尾'}`)
  }

  bang(): boolean {
    const d = this.s[this.i + 1]
    if (d !== '0' && d !== '1') this.fail('不支持的取反')
    this.i += 2
    return d === '0'
  }

  string(quote: string): string {
    let out = ''
    this.i += 1
    for (;;) {
      const c = this.s[this.i]
      if (c === undefined) this.fail('字符串没有结束')
      this.i += 1
      if (c === quote) return out
      if (quote === '`' && c === '$' && this.s[this.i] === '{') this.fail('不支持模板插值')
      out += c === '\\' ? this.escape() : c
    }
  }

  escape(): string {
    const c = this.s[this.i] ?? ''
    this.i += 1
    if (c === 'u' || c === 'x') {
      const size = c === 'u' ? 4 : 2
      const hex = this.s.slice(this.i, this.i + size)
      if (!/^[0-9a-fA-F]+$/.test(hex) || hex.length !== size) this.fail('转义不正确')
      this.i += size
      return String.fromCharCode(parseInt(hex, 16))
    }
    if (c === '\n') return ''
    return ESCAPES[c] ?? c
  }

  key(): string {
    this.skip()
    const c = this.s[this.i]
    if (c === '"' || c === "'") return this.string(c)
    const key = this.match(IDENT) ?? this.match(NUMBER)
    return key ?? this.fail('对象的键不正确')
  }

  list<T>(close: string, item: () => T): T[] {
    const items: T[] = []
    this.i += 1
    for (;;) {
      this.skip()
      if (this.s[this.i] === close) {
        this.i += 1
        return items
      }
      items.push(item())
      this.skip()
      if (this.s[this.i] === ',') this.i += 1
      else if (this.s[this.i] !== close) this.fail(`缺少 , 或 ${close}`)
    }
  }

  array(): unknown[] {
    return this.list(']', () => this.value())
  }

  object(): Record<string, unknown> {
    const entries = this.list('}', () => {
      const key = this.key()
      this.skip()
      if (this.s[this.i] !== ':') this.fail('缺少 :')
      this.i += 1
      return [key, this.value()] as const
    })
    return Object.fromEntries(entries)
  }
}

/** 从 start（应指向 { 或 [）读取一个字面量。 */
export function parseLiteral(source: string, start: number): unknown {
  return new Reader(source, start).value()
}
