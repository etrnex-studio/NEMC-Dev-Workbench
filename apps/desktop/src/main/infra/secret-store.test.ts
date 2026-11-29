import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSecretStore } from './secret-store'

// 模拟系统加密：密文带上密钥代次，代次变化后解密结果提示需要重新加密
const crypto = vi.hoisted(() => ({ available: true, generation: 1, decrypts: 0 }))
vi.mock('electron', () => ({
  safeStorage: {
    isAsyncEncryptionAvailable: async () => crypto.available,
    encryptStringAsync: async (text: string) => Buffer.from(`g${crypto.generation}|${text}`),
    decryptStringAsync: async (sealed: Buffer) => {
      crypto.decrypts += 1
      const [tag = '', ...rest] = sealed.toString().split('|')
      return { result: rest.join('|'), shouldReEncrypt: tag !== `g${crypto.generation}` }
    }
  }
}))

const logger = { debug() {}, info() {}, warn() {}, error() {} }
let dir = ''
const file = () => join(dir, 'secrets.json')
const saved = async () =>
  (JSON.parse(await readFile(file(), 'utf8')) as { entries: Record<string, string> }).entries

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'secrets-'))
  crypto.available = true
  crypto.generation = 1
  crypto.decrypts = 0
})
afterEach(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('机密存储', () => {
  it('加密后写入文件，新的实例可以解密读回；移除后读不到', async () => {
    const first = createSecretStore({ file: file(), logger })
    expect(await first.persistent()).toBe(true)
    await first.set('token', 'abc')
    expect(Object.values(await saved())).not.toContain('abc')
    const second = createSecretStore({ file: file(), logger })
    expect(await second.get('token')).toBe('abc')
    await second.remove('token')
    expect(await createSecretStore({ file: file(), logger }).get('token')).toBeNull()
  })

  it('系统提示需要重新加密时随即重写', async () => {
    await createSecretStore({ file: file(), logger }).set('token', 'abc')
    const before = (await saved())['token']
    crypto.generation = 2
    expect(await createSecretStore({ file: file(), logger }).get('token')).toBe('abc')
    const after = (await saved())['token']
    expect(after).not.toBe(before)
    expect(Buffer.from(after ?? '', 'base64').toString()).toBe('g2|abc')
  })

  it('加密服务不可用时只保存在内存中', async () => {
    crypto.available = false
    const store = createSecretStore({ file: file(), logger })
    expect(await store.persistent()).toBe(false)
    await store.set('token', 'abc')
    expect(await store.get('token')).toBe('abc')
    await expect(readFile(file(), 'utf8')).rejects.toThrow()
    expect(await createSecretStore({ file: file(), logger }).get('token')).toBeNull()
  })

  it('首次从磁盘解密后写入内存缓存，后续读取不再重复调用 DPAPI 解密', async () => {
    await createSecretStore({ file: file(), logger }).set('token', 'abc')
    const reader = createSecretStore({ file: file(), logger })
    expect(await reader.get('token')).toBe('abc')
    expect(await reader.get('token')).toBe('abc')
    expect(await reader.get('token')).toBe('abc')
    expect(crypto.decrypts).toBe(1)
  })
})
