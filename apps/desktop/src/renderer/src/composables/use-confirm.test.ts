import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useConfirm } from './use-confirm'

type Options = Record<string, unknown>

const shown = vi.hoisted(() => ({ kind: '', options: {} as Record<string, unknown> }))

vi.mock('naive-ui', () => ({
  useDialog: () => ({
    warning: (options: Options) => Object.assign(shown, { kind: 'warning', options }),
    info: (options: Options) => Object.assign(shown, { kind: 'info', options })
  })
}))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

/** 打开确认框后触发一个回调，返回 Promise 的结果。 */
async function answer(handler: string): Promise<boolean> {
  const pending = useConfirm()({ content: '内容' })
  const callback = shown.options[handler] as () => void
  callback()
  return pending
}

describe('useConfirm', () => {
  beforeEach(() => Object.assign(shown, { kind: '', options: {} }))

  it('点确认为 true', async () => {
    expect(await answer('onPositiveClick')).toBe(true)
  })

  it.each(['onNegativeClick', 'onClose', 'onMaskClick', 'onEsc'])('%s 为 false', async (h) => {
    expect(await answer(h)).toBe(false)
  })

  it('默认为警告样式与通用的标题、按钮文本', () => {
    void useConfirm()({ content: '内容' })
    expect(shown.kind).toBe('warning')
    expect(shown.options).toMatchObject({
      title: 'common.notice',
      content: '内容',
      positiveText: 'common.confirm',
      negativeText: 'common.cancel'
    })
  })

  it('可以指定标题、确认文本与只读提示样式', () => {
    void useConfirm()({ content: '内容', title: '标题', positiveText: '继续', tone: 'info' })
    expect(shown.kind).toBe('info')
    expect(shown.options).toMatchObject({ title: '标题', positiveText: '继续' })
  })
})
