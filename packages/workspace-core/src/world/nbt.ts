/**
 * 小端 NBT 的完整读写（基岩版 level.dat 使用）：读出的标签保留类型与键的顺序，原样写回；
 * 越界或标签类型不对时抛出 RangeError。
 */

export type Tag =
  | { readonly t: 'byte' | 'short' | 'int' | 'float' | 'double'; readonly v: number }
  | { readonly t: 'long'; readonly v: bigint }
  | { readonly t: 'string'; readonly v: string }
  | { readonly t: 'bytes'; readonly v: Uint8Array }
  | { readonly t: 'ints'; readonly v: readonly number[] }
  | { readonly t: 'longs'; readonly v: readonly bigint[] }
  | { readonly t: 'list'; readonly of: TagType; readonly v: readonly Tag[] }
  | { readonly t: 'compound'; readonly v: Compound }

type TagType = Tag['t'] | 'end'
export type Compound = Map<string, Tag>

const IDS: readonly TagType[] = [
  'end',
  'byte',
  'short',
  'int',
  'long',
  'float',
  'double',
  'bytes',
  'string',
  'list',
  'compound',
  'ints',
  'longs'
]
const MAX_DEPTH = 64
const UTF8_IN = new TextDecoder('utf-8')
const UTF8_OUT = new TextEncoder()

interface Cursor {
  readonly bytes: Uint8Array
  readonly view: DataView
  pos: number
}

function take(c: Cursor, n: number): number {
  if (n < 0 || c.pos + n > c.bytes.length) throw new RangeError('NBT 数据不完整')
  const at = c.pos
  c.pos += n
  return at
}

function typeOf(id: number): TagType {
  const type = IDS[id]
  if (!type) throw new RangeError(`未知的 NBT 标签 ${id}`)
  return type
}

function readString(c: Cursor): string {
  const length = c.view.getUint16(take(c, 2), true)
  const at = take(c, length)
  return UTF8_IN.decode(c.bytes.subarray(at, at + length))
}

function readCount(c: Cursor): number {
  const n = c.view.getInt32(take(c, 4), true)
  if (n < 0 || n > c.bytes.length) throw new RangeError('NBT 长度不对')
  return n
}

type Reader = (c: Cursor, depth: number) => Tag

const array = <T>(c: Cursor, width: number, read: (at: number) => T): T[] =>
  Array.from({ length: readCount(c) }, () => read(take(c, width)))

const READ: Readonly<Record<Exclude<TagType, 'end'>, Reader>> = {
  byte: (c) => ({ t: 'byte', v: c.view.getInt8(take(c, 1)) }),
  short: (c) => ({ t: 'short', v: c.view.getInt16(take(c, 2), true) }),
  int: (c) => ({ t: 'int', v: c.view.getInt32(take(c, 4), true) }),
  long: (c) => ({ t: 'long', v: c.view.getBigInt64(take(c, 8), true) }),
  float: (c) => ({ t: 'float', v: c.view.getFloat32(take(c, 4), true) }),
  double: (c) => ({ t: 'double', v: c.view.getFloat64(take(c, 8), true) }),
  bytes: (c) => {
    const at = take(c, readCount(c))
    return { t: 'bytes', v: c.bytes.slice(at, c.pos) }
  },
  string: (c) => ({ t: 'string', v: readString(c) }),
  list: (c, depth) => {
    const of = typeOf(c.view.getUint8(take(c, 1)))
    const n = readCount(c)
    const v = Array.from({ length: n }, () => readTag(c, of, depth + 1))
    return { t: 'list', of, v }
  },
  compound: (c, depth) => ({ t: 'compound', v: readCompound(c, depth) }),
  ints: (c) => ({ t: 'ints', v: array(c, 4, (at) => c.view.getInt32(at, true)) }),
  longs: (c) => ({ t: 'longs', v: array(c, 8, (at) => c.view.getBigInt64(at, true)) })
}

function readTag(c: Cursor, type: TagType, depth: number): Tag {
  if (type === 'end') throw new RangeError('NBT 列表的元素类型不对')
  if (depth > MAX_DEPTH) throw new RangeError('NBT 嵌套过深')
  return READ[type](c, depth)
}

function readCompound(c: Cursor, depth: number): Compound {
  const out: Compound = new Map()
  for (;;) {
    const type = typeOf(c.view.getUint8(take(c, 1)))
    if (type === 'end') return out
    out.set(readString(c), readTag(c, type, depth + 1))
  }
}

/** 从 offset 开始读一个带名称的根复合标签（名称忽略）。 */
export function readRoot(bytes: Uint8Array, offset: number): Compound {
  const c: Cursor = {
    bytes,
    view: new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength),
    pos: offset
  }
  if (typeOf(c.view.getUint8(take(c, 1))) !== 'compound') throw new RangeError('根标签不是复合标签')
  readString(c)
  return readCompound(c, 0)
}

/** 写入端：按需要扩容的字节缓冲。 */
class Writer {
  private buf = new Uint8Array(4096)
  private view = new DataView(this.buf.buffer)
  length = 0

  private room(n: number): number {
    if (this.length + n > this.buf.length) {
      const next = new Uint8Array(Math.max(this.buf.length * 2, this.length + n))
      next.set(this.buf)
      this.buf = next
      this.view = new DataView(next.buffer)
    }
    const at = this.length
    this.length += n
    return at
  }

  u8 = (v: number) => this.view.setUint8(this.room(1), v)
  i8 = (v: number) => this.view.setInt8(this.room(1), v)
  i16 = (v: number) => this.view.setInt16(this.room(2), v, true)
  u16 = (v: number) => this.view.setUint16(this.room(2), v, true)
  i32 = (v: number) => this.view.setInt32(this.room(4), v, true)
  i64 = (v: bigint) => this.view.setBigInt64(this.room(8), v, true)
  f32 = (v: number) => this.view.setFloat32(this.room(4), v, true)
  f64 = (v: number) => this.view.setFloat64(this.room(8), v, true)
  raw = (v: Uint8Array) => this.buf.set(v, this.room(v.length))
  str = (v: string) => {
    const bytes = UTF8_OUT.encode(v)
    this.u16(bytes.length)
    this.raw(bytes)
  }
  bytes = (): Uint8Array => this.buf.slice(0, this.length)
}

function writeTag(w: Writer, tag: Tag): void {
  switch (tag.t) {
    case 'byte':
      return w.i8(tag.v)
    case 'short':
      return w.i16(tag.v)
    case 'int':
      return w.i32(tag.v)
    case 'long':
      return w.i64(tag.v)
    case 'float':
      return w.f32(tag.v)
    case 'double':
      return w.f64(tag.v)
    case 'string':
      return w.str(tag.v)
    default:
      return writeComposite(w, tag)
  }
}

function writeComposite(w: Writer, tag: Tag): void {
  if (tag.t === 'bytes') {
    w.i32(tag.v.length)
    return w.raw(tag.v)
  }
  if (tag.t === 'ints') {
    w.i32(tag.v.length)
    return tag.v.forEach(w.i32)
  }
  if (tag.t === 'longs') {
    w.i32(tag.v.length)
    return tag.v.forEach(w.i64)
  }
  if (tag.t === 'list') {
    w.u8(IDS.indexOf(tag.of))
    w.i32(tag.v.length)
    return tag.v.forEach((item) => writeTag(w, item))
  }
  if (tag.t === 'compound') writeCompound(w, tag.v)
}

function writeCompound(w: Writer, compound: Compound): void {
  for (const [name, tag] of compound) {
    w.u8(IDS.indexOf(tag.t))
    w.str(name)
    writeTag(w, tag)
  }
  w.u8(0)
}

/** 写一个名称为空的根复合标签。 */
export function writeRoot(root: Compound): Uint8Array {
  const w = new Writer()
  w.u8(IDS.indexOf('compound'))
  w.str('')
  writeCompound(w, root)
  return w.bytes()
}
