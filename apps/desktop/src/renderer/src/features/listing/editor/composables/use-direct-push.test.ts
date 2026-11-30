import { ok } from '@workbench/shared'
import { effectScope, watch } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useDirectPush, type DirectStep } from './use-direct-push'

const mocks = vi.hoisted(() => ({
  context: vi.fn(),
  item: vi.fn(),
  uploadProjectPackage: vi.fn(),
  save: vi.fn(),
  selfTest: vi.fn(),
  invalidate: vi.fn()
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('../../../../composables/use-confirm', () => ({
  useConfirm: () => vi.fn(async () => true)
}))
vi.mock('../../../../composables/use-request', () => ({
  useRequest: () => ({ failureText: (f: { message?: string }) => f.message ?? 'err' })
}))
vi.mock('../../../../stores/item-briefs.store', () => ({
  useItemBriefsStore: () => ({ invalidate: mocks.invalidate })
}))
vi.mock('../editor-api', () => ({
  editorApi: {
    context: mocks.context,
    item: mocks.item,
    uploadProjectPackage: mocks.uploadProjectPackage,
    save: mocks.save,
    selfTest: mocks.selfTest
  }
}))
vi.mock('../model/form', () => ({
  formFromItem: (item: { name: string }) => ({ name: item.name, pack: null })
}))
vi.mock('../model/input', () => ({ toFormInput: () => ({}) }))
vi.mock('../model/package', () => ({ packageCategory: () => ({ priType: 2, subType: 21 }) }))
vi.mock('../model/validate', () => ({ validate: () => [] }))
vi.mock('../model/visibility', () => ({ visibility: () => ({}) }))

describe('useDirectPush', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.context.mockResolvedValue(ok({ user: { canSyncPc: true }, texts: { queueTooLong: '' } }))
    mocks.uploadProjectPackage.mockResolvedValue(
      ok({ uploadId: 'u1', fileName: 'demo.zip', size: 100, previewUrl: '', planId: null })
    )
    mocks.save.mockResolvedValue(ok({ itemId: '101', needCheckApply: false, queueLength: 0 }))
    mocks.selfTest.mockResolvedValue(ok({ needConfirm: false, queueLength: 0 }))
  })

  it('已上架组件执行直接推送并自测时走 updating 步骤，先调用更新接口再提交自测', async () => {
    mocks.item.mockResolvedValue(
      ok({ id: '101', name: '已上架模组', status: 'online', discountActivityStatus: '' })
    )
    const order: string[] = []
    mocks.save.mockImplementation(async () => {
      order.push('save')
      return ok({ itemId: '101', needCheckApply: false, queueLength: 0 })
    })
    mocks.selfTest.mockImplementation(async () => {
      order.push('selfTest')
      return ok({ needConfirm: false, queueLength: 0 })
    })
    const steps: DirectStep[] = []
    const scope = effectScope()
    const push = scope.run(() => {
      const api = useDirectPush('proj-1', true)
      watch(
        () => api.rows.value[0]?.step,
        (step) => {
          if (step) steps.push(step)
        },
        { flush: 'sync' }
      )
      return api
    })
    if (!push) throw new Error('scope')
    await push.start(['101'])
    expect(steps).toEqual(['waiting', 'packing', 'updating', 'testing', 'done'])
    expect(order).toEqual(['save', 'selfTest'])
    expect(mocks.invalidate).toHaveBeenCalledWith(['101'])
    scope.stop()
  })

  it('未提交组件执行直接推送时走 saving 步骤且不提交自测', async () => {
    mocks.item.mockResolvedValue(
      ok({ id: '102', name: '草稿模组', status: 'init', discountActivityStatus: '' })
    )
    const steps: DirectStep[] = []
    const scope = effectScope()
    const push = scope.run(() => {
      const api = useDirectPush('proj-1', false)
      watch(
        () => api.rows.value[0]?.step,
        (step) => {
          if (step) steps.push(step)
        },
        { flush: 'sync' }
      )
      return api
    })
    if (!push) throw new Error('scope')
    await push.start(['102'])
    expect(steps).toEqual(['waiting', 'packing', 'saving', 'done'])
    expect(mocks.selfTest).not.toHaveBeenCalled()
    scope.stop()
  })
})
