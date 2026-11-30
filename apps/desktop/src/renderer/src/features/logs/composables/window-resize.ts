/** 等窗口大小变化（resize 事件）；超过 wait 毫秒没有变化也继续。 */
export function nextResize(wait = 400): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      window.removeEventListener('resize', done)
      resolve()
    }
    const timer = setTimeout(done, wait)
    window.addEventListener('resize', done)
  })
}
