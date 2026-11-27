import { computed, h } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import type { DropdownOption } from 'naive-ui'
import { Award, Check, Plus, RefreshCw, Settings2, UserRound } from 'lucide-vue-next'
import { useSessionStore } from '../stores/session.store'

const icon = (component: typeof Check) => () => h(component, { size: 14 })

/** 侧栏账号块的下拉：切换账号、添加、管理、重新检查会话。 */
export function useAccountMenu() {
  const session = useSessionStore()
  const router = useRouter()
  const { t } = useI18n()

  const options = computed<DropdownOption[]>(() => {
    const accounts = session.accounts.map((a) => ({
      key: `switch:${a.id}`,
      label: a.name,
      icon: icon(a.id === session.active?.id ? Check : UserRound),
      disabled: a.id === session.active?.id
    }))
    const group = accounts.length
      ? [{ type: 'group', key: 'accounts', label: t('shell.switchAccount'), children: accounts }]
      : []
    return [
      ...group,
      ...(accounts.length ? [{ type: 'divider', key: 'd1' }] : []),
      { key: 'add', label: t('shell.addAccount'), icon: icon(Plus) },
      { key: 'manage', label: t('shell.manageAccounts'), icon: icon(Settings2) },
      ...(session.active
        ? [{ key: 'developer', label: t('nav.developer'), icon: icon(Award) }]
        : []),
      ...(session.active
        ? [{ key: 'refresh', label: t('shell.refreshSession'), icon: icon(RefreshCw) }]
        : [])
    ]
  })

  async function select(key: string): Promise<void> {
    if (key.startsWith('switch:')) return void (await session.switchTo(key.slice(7)))
    if (key === 'add') return void (await router.push({ name: 'login' }))
    if (key === 'manage') return void (await router.push({ name: 'accounts' }))
    if (key === 'developer') return void (await router.push({ name: 'developer' }))
    if (key === 'refresh') await session.refresh()
  }

  return { options, select }
}
