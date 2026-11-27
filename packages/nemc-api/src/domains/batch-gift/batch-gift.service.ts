import { isOk, ok, type Result, mapOk } from '@workbench/shared'
import {
  confirmBatchGiftPay,
  createBatchGiftOrder,
  deleteBatchGiftOrder,
  getBatchGiftDetail,
  getBatchGiftList,
  getBatchGiftTemplate,
  sendBatchGiftPayCode
} from '../../endpoints/endpoints.gen'
import type { Page, PageQuery } from '../../mapping/read'
import type { DownloadedFile, Transport } from '../../transport/transport'
import { toCreated, toDetail, toOrderQuery, toOrdersPage } from './batch-gift.mapper'
import type {
  BatchGiftCreated,
  BatchGiftDetail,
  BatchGiftOrder,
  BatchGiftOrderQuery
} from './batch-gift.types'

export interface BatchGiftService {
  orders(query: BatchGiftOrderQuery, page: PageQuery): Promise<Result<Page<BatchGiftOrder>>>
  detail(orderId: string): Promise<Result<BatchGiftDetail>>
  /** 导入模板（CSV）。 */
  template(): Promise<Result<DownloadedFile>>
  /** fileUrl 为文件服务返回的 CSV 地址；创建后订单处于待支付，不扣款。 */
  createOrder(fileUrl: string): Promise<Result<BatchGiftCreated>>
  /** 向绑定的玩家账号邮箱发送 6 位支付验证码。 */
  sendPayCode(orderId: string): Promise<Result<null>>
  /** 扣除钻石并开始发货，不可撤销。 */
  pay(orderId: string, verifyCode: string): Promise<Result<null>>
  /** 只能删除待支付或支付中的订单。平台用 POST，不是 DELETE。 */
  remove(orderId: string): Promise<Result<null>>
}

const toNull = (result: Result<unknown>): Result<null> => (isOk(result) ? ok(null) : result)

export function createBatchGiftService(transport: Transport): BatchGiftService {
  const post = (path: string, body: unknown = {}) =>
    transport.request({ method: 'POST', path, body })
  return {
    orders: async (query, page) => {
      const result = await transport.request({
        method: 'GET',
        path: getBatchGiftList.path(),
        query: { ...toOrderQuery(query), ...page }
      })
      return mapOk(result, (v) => toOrdersPage(v))
    },
    detail: async (orderId) => {
      const result = await transport.request({
        method: 'GET',
        path: getBatchGiftDetail.path(orderId)
      })
      return mapOk(result, (v) => toDetail(v))
    },
    template: () => transport.download({ path: getBatchGiftTemplate.path() }),
    createOrder: async (fileUrl) => {
      const result = await post(createBatchGiftOrder.path(), { file_url: fileUrl })
      return mapOk(result, (v) => toCreated(v))
    },
    sendPayCode: async (orderId) => toNull(await post(sendBatchGiftPayCode.path(orderId))),
    pay: async (orderId, verifyCode) =>
      toNull(await post(confirmBatchGiftPay.path(orderId), { verify_code: verifyCode })),
    remove: async (orderId) => toNull(await post(deleteBatchGiftOrder.path(orderId)))
  }
}
