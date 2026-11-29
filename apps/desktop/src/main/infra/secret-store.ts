import { safeStorage } from 'electron'
import { z } from 'zod'
import { createJsonStore } from './json-store'
import type { Logger } from './logger'

/** 机密（例如 GitHub 令牌）的存储：只在主进程使用，值不进入日志与渲染进程。 */
export interface SecretStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
  /** 系统加密服务是否可用；不可用时只保存在内存中，本次运行有效。 */
  persistent(): Promise<boolean>
}

const secretsSchema = z.object({
  version: z.literal(1),
  entries: z.record(z.string(), z.string().max(64_000))
})
type SecretsFile = z.infer<typeof secretsSchema>

/**
 * 用 safeStorage 的异步接口（Windows DPAPI、macOS 钥匙串、Linux 密钥环）加密后写入文件；
 * 同步接口加密的旧数据也能解密，系统提示需要重新加密时随即重写。
 */
export function createSecretStore(options: { file: string; logger: Logger }): SecretStore {
  const store = createJsonStore<SecretsFile>({
    file: options.file,
    schema: secretsSchema,
    defaults: () => ({ version: 1, entries: {} }),
    logger: options.logger
  })
  const memory = new Map<string, string>()
  // 异步加密服务第一次使用时才初始化，结果在本次运行中不变
  let available: Promise<boolean> | null = null
  const persistent = () => (available ??= safeStorage.isAsyncEncryptionAvailable())
  const seal = async (value: string) =>
    (await safeStorage.encryptStringAsync(value)).toString('base64')

  async function update(change: (entries: Record<string, string>) => void): Promise<void> {
    const file = await store.read()
    const entries = { ...file.entries }
    change(entries)
    await store.write({ version: 1, entries })
  }

  return {
    persistent,
    async get(key) {
      if (memory.has(key)) return memory.get(key) ?? null
      if (!(await persistent())) return null
      const sealed = (await store.read()).entries[key]
      if (!sealed) return null
      try {
        const opened = await safeStorage.decryptStringAsync(Buffer.from(sealed, 'base64'))
        if (opened.shouldReEncrypt) {
          const resealed = await seal(opened.result)
          await update((entries) => (entries[key] = resealed))
        }
        memory.set(key, opened.result)
        return opened.result
      } catch {
        options.logger.warn('secrets', `无法解密已保存的机密：${key}`)
        return null
      }
    },
    async set(key, value) {
      memory.set(key, value)
      if (!(await persistent())) return
      const sealed = await seal(value)
      await update((entries) => (entries[key] = sealed))
    },
    async remove(key) {
      memory.delete(key)
      if (await persistent()) await update((entries) => delete entries[key])
    }
  }
}
