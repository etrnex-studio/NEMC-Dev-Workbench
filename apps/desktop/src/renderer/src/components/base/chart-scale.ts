/** 坐标轴刻度：取 1、2、5 × 10ⁿ 的步长，刻度覆盖 [min, max]。 */
export function niceTicks(min: number, max: number, count: number): number[] {
  if (max <= min) return [min, min + 1]
  const raw = (max - min) / count
  const power = 10 ** Math.floor(Math.log10(raw))
  const step = ([1, 2, 5, 10].find((m) => m * power >= raw) ?? 10) * power
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  // 最后一个刻度不小于最大值
  for (let v = start; ticks.length === 0 || (ticks[ticks.length - 1] ?? 0) < max; v += step) {
    ticks.push(Number(v.toFixed(10)))
  }
  return ticks
}
