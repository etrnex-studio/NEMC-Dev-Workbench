import { mkdir, mkdtemp, open, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createJsonStore } from './json-store'
import type { Logger } from './logger'

const schema = z.object({ locale: z.enum(['zh-CN', 'en-US']) })
const warnings: string[] = []
const logger: Logger = { debug() {}, info() {}, warn: (_s, m) => void warnings.push(m), error() {} }

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'nw-store-'))
  warnings.length = 0
})
afterEach(() => rm(dir, { recursive: true, force: true }))

const store = () =>
  createJsonStore({
    file: join(dir, 'settings.json'),
    schema,
    defaults: () => ({ locale: 'zh-CN' as const }),
    logger
  })

describe('createJsonStore', () => {
  it('文件不存在时返回默认值', async () => {
    expect(await store().read()).toEqual({ locale: 'zh-CN' })
  })

  it('写入后可以读回，且不残留临时文件', async () => {
    await store().write({ locale: 'en-US' })
    expect(await store().read()).toEqual({ locale: 'en-US' })
    expect(await readdir(dir)).toEqual(['settings.json'])
  })

  it('内容无效时备份原文件并回退默认值', async () => {
    await writeFile(join(dir, 'settings.json'), '{"locale":"fr"}')
    expect(await store().read()).toEqual({ locale: 'zh-CN' })
    const files = await readdir(dir)
    expect(files.some((f) => f.startsWith('settings.json.invalid-'))).toBe(true)
    expect(warnings).toHaveLength(1)
    const backup = files.find((f) => f.startsWith('settings.json.invalid-')) ?? ''
    expect(await readFile(join(dir, backup), 'utf8')).toBe('{"locale":"fr"}')
  })

  it('并发写入排队进行；目标文件被占用时稍后重试', async () => {
    await store().write({ locale: 'zh-CN' })
    const handle = await open(join(dir, 'settings.json'), 'r')
    setTimeout(() => void handle.close(), 60)
    await Promise.all([
      store().write({ locale: 'en-US' }),
      store().write({ locale: 'zh-CN' }),
      store().write({ locale: 'en-US' })
    ])
    expect(await store().read()).toEqual({ locale: 'en-US' })
    expect(await readdir(dir)).toEqual(['settings.json'])
  })

  it('并发的读改写排队进行，不会互相覆盖', async () => {
    await store().write({ locale: 'zh-CN' })
    const flip = (v: { locale: 'zh-CN' | 'en-US' }) => ({
      locale: v.locale === 'zh-CN' ? ('en-US' as const) : ('zh-CN' as const)
    })
    await Promise.all([store().update(flip), store().update(flip), store().update(flip)])
    expect(await store().read()).toEqual({ locale: 'en-US' })
  })

  it('读取遇到非 ENOENT 错误时向上抛出，不在 update 中误用默认值覆写', async () => {
    // 把目标路径建成目录，触发 EISDIR 读取错误
    await mkdir(join(dir, 'settings.json'))
    await expect(store().read()).rejects.toThrow()
    await expect(store().update(() => ({ locale: 'en-US' }))).rejects.toThrow()
  })
})
