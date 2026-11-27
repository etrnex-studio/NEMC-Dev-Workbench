import type { DemoRoute } from '../../demo/demo-router'
import { getAgreement, postAgreementReaded, postAgreementView } from '../../endpoints/endpoints.gen'

export interface AgreementsDemo {
  readonly routes: DemoRoute[]
  /** 合并进 users/me 的 agreement：同意过的协议不再标记为需要同意。 */
  userInfo(): { agreement: Record<string, boolean> }
}

/** pending 是 users/me 初始的 agreement 标记，例如 { bonus_agreement: true }。 */
export function agreementsDemo(pending: Readonly<Record<string, boolean>>): AgreementsDemo {
  const agreed = new Set<string>()
  const answer = (body: unknown): Record<string, never> => {
    const { type, result } = (body ?? {}) as { type?: unknown; result?: unknown }
    if (typeof type === 'string' && result === 'agree') agreed.add(type)
    return {}
  }
  return {
    routes: [
      {
        method: 'GET',
        path: getAgreement.path(),
        handle: ({ query }) => ({
          id: query.get('type') ?? '',
          ag_id: 'demo-1',
          content:
            '<p>这是演示用的协议正文。</p><p>真实平台的协议以开发者平台网页端展示的内容为准。</p>',
          update_time: 1_700_000_000
        })
      },
      { method: 'POST', path: postAgreementView.path(), handle: () => ({}) },
      { method: 'POST', path: postAgreementReaded.path(), handle: ({ body }) => answer(body) }
    ],
    userInfo: () => ({
      agreement: Object.fromEntries(
        Object.entries(pending).map(([type, flag]) => [type, flag && !agreed.has(type)])
      )
    })
  }
}
