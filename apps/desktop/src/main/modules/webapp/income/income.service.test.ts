import { createNemcClient } from '@workbench/nemc-api'
import { createDemoPlatform } from '@workbench/nemc-api/demo'
import { fail, isOk, ok } from '@workbench/shared'
import { describe, expect, it, vi } from 'vitest'
import { fakeGate, signedOut } from '../__fixtures__/gate'
import type { WebappContext, WebappDeps } from '../webapp.context'
import { createIncomePageService } from './income.service'

const logger = { debug() {}, info: vi.fn(), warn() {}, error() {} }

function contextOf(gate: WebappDeps['gate'], dialogs: WebappDeps['dialogs']): WebappContext {
  const deps: WebappDeps = {
    gate,
    logger,
    dialogs,
    imageSize: () => null,
    identity: async () => null,
    fetchImage: async () => fail('invalid', '测试'),
    projectPackage: async () => fail('invalid', '测试'),
    issueApproval: vi.fn()
  }
  return { gate, deps }
}

function setup(demo: boolean) {
  const client = createNemcClient({ fetch: createDemoPlatform({ latencyMs: 0 }).fetch })
  const pick = vi.fn(async () =>
    ok({ name: 'invoice.pdf', bytes: new TextEncoder().encode('%PDF-1.4 demo') })
  )
  const save = vi.fn(async (name: string) => ok({ path: `D:/out/${name}` }))
  const ctx = contextOf(fakeGate(ok({ client, demo })), { pick, save, choosePath: vi.fn() })
  return { page: createIncomePageService(ctx), pick, save }
}

describe('收益管理主进程服务', () => {
  it('发票只在主进程上传，界面拿到引用后提交结算', async () => {
    const { page, pick } = setup(true)
    const upload = await page.uploadInvoice()
    expect(pick).toHaveBeenCalledWith(
      expect.objectContaining({ extensions: ['png', 'jpg', 'jpeg', 'pdf'], maxBytes: 8388608 })
    )
    expect(upload).toMatchObject({ kind: 'ok', value: { fileName: 'invoice.pdf' } })
    expect(JSON.stringify(upload)).not.toContain('demo.invalid')
    const uploadId = isOk(upload) ? upload.value.uploadId : ''
    const id = latestMonthId()
    expect(await page.apply({ id, invoiceIds: [uploadId] })).toEqual(ok(null))
  })

  it('引用失效时不提交', async () => {
    const { page } = setup(true)
    expect(
      await page.apply({ id: 'x', invoiceIds: ['00000000-0000-4000-8000-000000000000'] })
    ).toMatchObject({ kind: 'invalid', code: 'upload_expired' })
  })

  it('结算页上下文；导出经保存对话框', async () => {
    const { page, save } = setup(true)
    const context = await page.settlementContext()
    expect(context.kind).toBe('ok')
    if (isOk(context)) expect(context.value).not.toHaveProperty('notice')
    const day = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
    const saved = await page.exportOrders({
      kind: 'pe',
      itemId: '10000002',
      from: day - 30 * 86_400_000,
      to: day,
      start: 0
    })
    expect(saved).toEqual(ok({ path: 'D:/out/incomes.csv' }))
    expect(save).toHaveBeenCalledWith('incomes.csv', expect.any(Uint8Array))
  })

  it('没有登录时 session 为未登录', async () => {
    const dialogs = { pick: vi.fn(), save: vi.fn(), choosePath: vi.fn() }
    const page = createIncomePageService(contextOf(fakeGate(signedOut()), dialogs))
    expect(await page.session()).toEqual(ok({ signedIn: false, demo: false }))
  })
})

/** 演示数据中最近一个完整月份的手机端记录：未结算且满 1000 元。 */
function latestMonthId(): string {
  const now = new Date()
  const d = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  return `demo-inc-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}-pe`
}
