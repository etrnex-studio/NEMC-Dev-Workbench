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

export interface TooltipBounds {
  readonly cursorX: number
  readonly containerWidth: number
  readonly tipWidth: number
  readonly gap?: number
  readonly margin?: number
}

/** 计算图表悬浮卡片的水平位置：优先避开指示线放在右/左侧，容器较窄时严格钳制在边缘内，防止被裁切。 */
export function tooltipStyle(input: TooltipBounds): { left: string } | { right: string } {
  const gap = input.gap ?? 12
  const margin = input.margin ?? 8
  const { cursorX, containerWidth, tipWidth } = input
  if (tipWidth <= 0) {
    return cursorX > containerWidth / 2
      ? { right: `${Math.max(margin, Math.round(containerWidth - cursorX + gap))}px` }
      : { left: `${Math.max(margin, Math.round(cursorX + gap))}px` }
  }
  const maxLeft = Math.max(margin, containerWidth - margin - tipWidth)
  const rightSide = cursorX + gap
  if (rightSide <= maxLeft) return { left: `${Math.max(margin, Math.round(rightSide))}px` }
  const leftSide = cursorX - gap - tipWidth
  if (leftSide >= margin) return { left: `${Math.min(maxLeft, Math.round(leftSide))}px` }
  const centered = cursorX - tipWidth / 2
  return { left: `${Math.round(Math.min(maxLeft, Math.max(margin, centered)))}px` }
}
