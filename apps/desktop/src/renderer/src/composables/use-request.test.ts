import { describe, expect, it, vi } from 'vitest'
import { fail, ok, type Result } from '@workbench/shared'
import { useLoader } from './use-request'

const shown = vi.hoisted(() => ({ errors: [] as string[] }))

vi.mock('naive-ui', () => ({
  useMessage: () => ({
    error: (text: string) => shown.errors.push(text),
    success: () => undefined
  })
}))
vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key, te: () => false })
}))

/** 手动应答的请求：按发出顺序记下，测试里决定先后。 */
function pending<T>() {
  const calls: ((result: Result<T>) => void)[] = []
  const call = () => new Promise<Result<T>>((resolve) => calls.push(resolve))
  return { call, answer: (i: number, result: Result<T>) => calls[i]?.(result) }
}

describe('useLoader', () => {
  it('后发的请求先返回时，先发的响应被丢弃，两次 load 都得到最后一次的结果', async () => {
    const req = pending<string>()
    const loader = useLoader(req.call)
    const first = loader.load()
    const second = loader.load()
    req.answer(1, ok('新'))
    req.answer(0, ok('旧'))
    expect(await second).toBe(true)
    expect(await first).toBe(true)
    expect(loader.data.value).toBe('新')
    expect(loader.loading.value).toBe(false)
  })

  it('reset 清空数据并丢弃进行中的请求，失败也不提示', async () => {
    shown.errors = []
    const req = pending<string>()
    const loader = useLoader(req.call)
    loader.data.value = '上一个账号'
    const stale = loader.load()
    loader.reset()
    expect(loader.data.value).toBeNull()
    expect(loader.loading.value).toBe(false)
    req.answer(0, fail('unauthenticated', '未登录'))
    expect(await stale).toBe(false)
    expect(loader.data.value).toBeNull()
    expect(shown.errors).toEqual([])
  })

  it('最后一次请求失败时提示并返回 false，保留原有数据', async () => {
    shown.errors = []
    const req = pending<string>()
    const loader = useLoader(req.call)
    loader.data.value = '原有'
    const done = loader.load()
    req.answer(0, fail('unknown', '超时'))
    expect(await done).toBe(false)
    expect(loader.data.value).toBe('原有')
    expect(shown.errors).toEqual(['errors.unknown'])
  })
})
