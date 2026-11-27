import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useDialog, useMessage } from 'naive-ui'
import { isOk, type Result } from '@workbench/shared'
import type { AccountsView, AccountView } from '../../../../../shared/dto/accounts'
import { useSessionStore } from '../../../stores/session.store'

export type AccountActions = ReturnType<typeof useAccountActions>

/** 账号行上的操作；移除前要确认，并说明只影响本机会话。 */
export function useAccountActions() {
  const session = useSessionStore()
  const router = useRouter()
  const message = useMessage()
  const dialog = useDialog()
  const { t } = useI18n()
  const renaming = ref<AccountView | null>(null)
  const viewing = ref<AccountView | null>(null)

  const report = (result: Result<AccountsView>, success?: string): boolean => {
    if (!isOk(result)) message.error(t('accounts.failed'))
    else if (success) message.success(success)
    return isOk(result)
  }

  const switchTo = async (account: AccountView): Promise<void> =>
    void report(await session.switchTo(account.id), t('accounts.switched', { name: account.name }))

  const confirmRemove = (account: AccountView): void =>
    void dialog.warning({
      title: t('accounts.remove.title'),
      content: t('accounts.remove.content', { name: account.name }),
      positiveText: t('accounts.remove.confirm'),
      negativeText: t('common.cancel'),
      onPositiveClick: async () => void report(await session.remove(account.id))
    })

  async function saveAlias(alias: string): Promise<void> {
    const target = renaming.value
    if (!target) return
    if (report(await session.rename(target.id, alias.trim() || null))) renaming.value = null
  }

  return {
    renaming,
    viewing,
    showInfo: (account: AccountView) => void (viewing.value = account),
    switchTo,
    confirmRemove,
    saveAlias,
    rename: (account: AccountView) => void (renaming.value = account),
    relogin: () => void router.push({ name: 'login' }),
    refresh: async () => void report(await session.refresh())
  }
}
