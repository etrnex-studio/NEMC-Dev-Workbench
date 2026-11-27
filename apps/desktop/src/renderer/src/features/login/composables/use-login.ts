import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { isOk, type Result } from '@workbench/shared'
import type { LoginOutcome } from '../../../../../shared/dto/accounts'
import { useSessionStore } from '../../../stores/session.store'
import { useLoginFeedback } from './use-login-feedback'

/** 两种登录方式共用：提交、提示结果，成功后进入账号管理页。 */
export function useLogin() {
  const session = useSessionStore()
  const router = useRouter()
  const message = useMessage()
  const { failureText, successText } = useLoginFeedback()
  const busy = ref(false)

  async function complete(result: Result<LoginOutcome>): Promise<void> {
    if (!isOk(result)) return void message.error(failureText(result))
    await session.init()
    const account = session.accounts.find((a) => a.id === result.value.accountId)
    message.success(successText(result.value, account?.name ?? ''))
    await router.push({ name: 'accounts' })
  }

  async function withCookie(header: string): Promise<void> {
    busy.value = true
    try {
      await complete(await session.loginWithCookie(header))
    } finally {
      busy.value = false
    }
  }

  return {
    busy,
    stage: computed(() => session.loginStage),
    withCookie,
    official: async () => complete(await session.loginOfficial()),
    demo: async () => complete(await session.loginDemo()),
    cancel: () => session.cancelLogin()
  }
}
