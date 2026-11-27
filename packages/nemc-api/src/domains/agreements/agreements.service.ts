import { isOk, ok, type Result } from '@workbench/shared'
import { getAgreement, postAgreementReaded, postAgreementView } from '../../endpoints/endpoints.gen'
import { asRecord, readSeconds, readString } from '../../mapping/read'
import type { Transport } from '../../transport/transport'

export interface Agreement {
  readonly id: string
  readonly versionId: string
  /** 平台返回的 HTML 原文；界面只按纯文本显示。 */
  readonly html: string
  readonly updatedAt: number | null
}

/** 平台协议，例如推广位协议（type=promotion_banner）。 */
export interface AgreementsService {
  get(type: string): Promise<Result<Agreement>>
  markViewed(type: string): Promise<Result<null>>
  answer(type: string, agree: boolean): Promise<Result<null>>
}

export function createAgreementsService(transport: Transport): AgreementsService {
  const post = async (path: string, body: unknown): Promise<Result<null>> => {
    const result = await transport.request({ method: 'POST', path, body })
    return isOk(result) ? ok(null) : result
  }
  return {
    get: async (type) => {
      const result = await transport.request({
        method: 'GET',
        path: getAgreement.path(),
        query: { type }
      })
      if (!isOk(result)) return result
      const d = asRecord(result.value)
      return ok({
        id: readString(d['id']),
        versionId: readString(d['ag_id']),
        html: readString(d['content']),
        updatedAt: readSeconds(d['update_time'])
      })
    },
    markViewed: (type) => post(postAgreementView.path(), { type }),
    answer: (type, agree) =>
      post(postAgreementReaded.path(), { type, result: agree ? 'agree' : 'disagree' })
  }
}
