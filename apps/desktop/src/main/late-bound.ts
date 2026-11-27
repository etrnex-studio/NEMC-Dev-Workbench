/** 组合根里互相需要的两个模块：先交出引用，创建完再填上；用到时还没填上就失败，不悄悄返回空值。 */
export interface LateBound<T> {
  get(): T
  set(value: T): void
}

export function lateBound<T>(name: string): LateBound<T> {
  let value: T | undefined
  return {
    get() {
      if (value === undefined) throw new Error(`${name}尚未就绪`)
      return value
    },
    set: (next) => void (value = next)
  }
}
