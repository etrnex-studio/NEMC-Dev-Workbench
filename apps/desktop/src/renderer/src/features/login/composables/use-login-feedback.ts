import { useI18n } from 'vue-i18n'
import type { Failure } from '@workbench/shared'
import { LOGIN_FAILURE, type LoginOutcome } from '../../../../../shared/dto/accounts'

const CODE_KEYS: Readonly<Record<string, string>> = {
  [LOGIN_FAILURE.noCookies]: 'login.errors.noCookies',
  [LOGIN_FAILURE.missingCookies]: 'login.errors.missingCookies',
  [LOGIN_FAILURE.cancelled]: 'login.errors.cancelled',
  [LOGIN_FAILURE.timeout]: 'login.errors.timeout',
  [LOGIN_FAILURE.busy]: 'login.errors.busy'
}

const KIND_KEYS: Readonly<Partial<Record<Failure['kind'], string>>> = {
  unauthenticated: 'login.errors.expired',
  unknown: 'login.errors.network'
}

/** 登录结果的界面文本：按失败码与类别本地化，平台业务拒绝原样展示平台的说明。 */
export function useLoginFeedback() {
  const { t } = useI18n()

  function failureText(failure: Failure): string {
    const code = failure.code ?? ''
    if (code.startsWith(LOGIN_FAILURE.restrictedPrefix)) {
      const reason = t(`session.restrictions.${code.slice(LOGIN_FAILURE.restrictedPrefix.length)}`)
      return t('login.errors.restricted', { reason })
    }
    const key = CODE_KEYS[code] ?? KIND_KEYS[failure.kind]
    if (key) return t(key)
    return failure.kind === 'rejected' ? failure.message : t('login.errors.internal')
  }

  const successText = (outcome: LoginOutcome, name: string): string =>
    t(outcome.isNew ? 'login.success.added' : 'login.success.merged', { name })

  return { failureText, successText }
}
