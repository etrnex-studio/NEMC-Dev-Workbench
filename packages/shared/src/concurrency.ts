/** 有界并发工具：以固定并发数遍历任务，零运行时依赖，主进程与渲染进程共用。 */
export interface PoolOptions {
  readonly limit: number
  /** 返回 true 时停止领取后续任务。 */
  readonly stop?: () => boolean
}

/** 以固定并发执行异步任务，支持通过 stop 提前中止派发。 */
export async function runPool<T>(
  items: readonly T[],
  options: PoolOptions,
  task: (item: T, index: number) => Promise<void>
): Promise<void> {
  const limit = Math.max(1, Math.min(options.limit, items.length))
  if (items.length === 0) return
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < items.length && !options.stop?.()) {
      const i = next++
      if (i < items.length) await task(items[i] as T, i)
    }
  }
  await Promise.all(Array.from({ length: limit }, worker))
}

/** 以固定并发映射数组，保留原始顺序。 */
export async function mapConcurrent<T, R>(
  items: readonly T[],
  limit: number,
  task: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out = new Array<R>(items.length)
  await runPool(items, { limit }, async (item, i) => {
    out[i] = await task(item, i)
  })
  return out
}
