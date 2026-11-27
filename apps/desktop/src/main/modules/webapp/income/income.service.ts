import { randomUUID } from 'node:crypto'
import type { InvoiceFile } from '@workbench/nemc-api'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import type {
  IncomeExportRequest,
  IncomeSession,
  InvoiceUploadRef,
  SettlementApplyRequest,
  SettlementContext
} from '../../../../shared/dto/income'
import type { WebappContext } from '../webapp.context'

const INVOICE_RULE = {
  title: 'invoice',
  extensions: ['png', 'jpg', 'jpeg', 'pdf'],
  maxBytes: 8 * 1024 * 1024
} as const
// 上传结果只在本次运行中有效，数量有上限，避免无限增长
const MAX_UPLOADS = 20

const MIME: Readonly<Record<string, string>> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  pdf: 'application/pdf'
}
const extensionOf = (name: string): string => name.split('.').pop()?.toLowerCase() ?? ''

export interface IncomePageService {
  session(): Promise<Result<IncomeSession>>
  settlementContext(): Promise<Result<SettlementContext>>
  /** 导出文件在会话分区内下载，再由用户选择保存位置。 */
  exportOrders(request: IncomeExportRequest): Promise<Result<{ path: string }>>
  /** 发票只在主进程读取与上传；地址留在主进程，界面只拿到引用。 */
  uploadInvoice(): Promise<Result<InvoiceUploadRef>>
  apply(request: SettlementApplyRequest): Promise<Result<null>>
}

function createReads({ gate, deps }: WebappContext) {
  return {
    async session(): Promise<Result<IncomeSession>> {
      const demo = await gate.demo()
      return ok({ signedIn: demo !== null, demo: demo === true })
    },
    settlementContext: () =>
      gate.read(async (client): Promise<Result<SettlementContext>> => {
        const [account, usage] = await Promise.all([
          client.income.account(),
          client.income.usageCostVisible()
        ])
        if (!isOk(account)) return account
        // 列开关读取失败时按不显示处理
        return ok({ account: account.value, usageCostVisible: isOk(usage) && usage.value })
      }),
    async exportOrders({ kind, itemId, from, to, start }: IncomeExportRequest) {
      const file = await gate.read((client) =>
        client.income.exportOrders({ kind, itemId }, { from, to, start })
      )
      if (!isOk(file)) return file
      return deps.dialogs.save(file.value.fileName || `收益统计_${itemId}.csv`, file.value.bytes)
    }
  }
}

function createWrites({ gate, deps }: WebappContext) {
  const uploads = new Map<string, InvoiceFile>()
  return {
    async uploadInvoice(): Promise<Result<InvoiceUploadRef>> {
      const picked = await deps.dialogs.pick(INVOICE_RULE)
      if (!isOk(picked)) return picked
      const { name, bytes } = picked.value
      const extension = extensionOf(name)
      const uploaded = await gate.write('getFilepick', (client) =>
        client.files.upload(new Blob([bytes], { type: MIME[extension] ?? '' }), {
          fileType: extension,
          secure: false,
          fileName: name
        })
      )
      if (!isOk(uploaded)) return uploaded
      const uploadId = randomUUID()
      if (uploads.size >= MAX_UPLOADS) uploads.delete(uploads.keys().next().value ?? '')
      uploads.set(uploadId, {
        name,
        url: uploaded.value.url,
        uploadedAt: Math.floor(Date.now() / 1000)
      })
      return ok({ uploadId, fileName: name, size: bytes.byteLength })
    },
    async apply({ id, invoiceIds }: SettlementApplyRequest): Promise<Result<null>> {
      const invoices = invoiceIds.map((uploadId) => uploads.get(uploadId))
      if (invoices.some((f) => f === undefined)) {
        return fail('invalid', '上传结果已失效，请重新上传', { code: 'upload_expired' })
      }
      const files = invoices.flatMap((f) => (f ? [f] : []))
      return gate.write('putIncomesApply', (client) => client.income.apply(id, files))
    }
  }
}

export function createIncomePageService(ctx: WebappContext): IncomePageService {
  return { ...createReads(ctx), ...createWrites(ctx) }
}
