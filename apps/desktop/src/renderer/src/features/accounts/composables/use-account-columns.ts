import { computed, h, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAvatar, NButton, type DataTableColumns } from 'naive-ui'
import type { AccountView } from '../../../../../shared/dto/accounts'
import SessionStateTag from '../../../components/domain/SessionStateTag.vue'
import { useSettingsStore } from '../../../stores/settings.store'
import type { AccountActions } from './use-account-actions'

type Translate = ReturnType<typeof useI18n>['t']

function actionButtons(account: AccountView, isActive: boolean, deps: [AccountActions, Translate]) {
  const [actions, t] = deps
  const link = (label: string, onClick: () => void, type: 'primary' | 'error' = 'primary') =>
    h(NButton, { text: true, size: 'small', type, onClick }, () => label)
  return [
    account.session.state === 'expired'
      ? link(t('accounts.actions.relogin'), actions.relogin)
      : null,
    link(t('accounts.actions.info'), () => actions.showInfo(account)),
    isActive ? null : link(t('accounts.actions.switch'), () => void actions.switchTo(account)),
    link(t('accounts.actions.rename'), () => actions.rename(account)),
    link(t('accounts.actions.remove'), () => actions.confirmRemove(account), 'error')
  ]
}

function accountCell(account: AccountView, isActive: boolean, t: Translate) {
  return h('div', { class: 'account-cell' }, [
    // NAvatar 有默认插槽时优先显示文字，有头像时不传插槽
    account.avatarUrl
      ? h(NAvatar, { size: 28, src: account.avatarUrl, objectFit: 'cover' })
      : h(NAvatar, { size: 28 }, () => account.name.slice(0, 1)),
    h('div', { class: 'account-cell__main' }, [
      h('b', account.name),
      isActive ? h('span', t('accounts.current')) : null
    ])
  ])
}

/** 账号表的列定义；行内元素由渲染函数生成，样式在页面中用 :deep 声明。 */
export function useAccountColumns(actions: AccountActions, activeId: Ref<string | null>) {
  const { t } = useI18n()
  const settings = useSettingsStore()
  const time = computed(
    () => new Intl.DateTimeFormat(settings.locale, { dateStyle: 'medium', timeStyle: 'short' })
  )
  return computed<DataTableColumns<AccountView>>(() => [
    {
      title: t('accounts.columns.account'),
      key: 'name',
      minWidth: 180,
      render: (a) => accountCell(a, a.id === activeId.value, t)
    },
    {
      title: t('accounts.columns.channel'),
      key: 'channel',
      width: 120,
      render: (a) => t(`accounts.channels.${a.channel}`)
    },
    {
      title: t('accounts.columns.method'),
      key: 'method',
      width: 120,
      render: (a) => t(`accounts.methods.${a.method}`)
    },
    {
      title: t('accounts.columns.session'),
      key: 'session',
      width: 240,
      render: (a) =>
        h('div', { class: 'account-session' }, [
          a.developerLevel ? h('span', a.developerLevel) : null,
          h(SessionStateTag, { session: a.session })
        ])
    },
    {
      title: t('accounts.columns.lastUsed'),
      key: 'lastUsedAt',
      width: 180,
      render: (a) => time.value.format(a.lastUsedAt)
    },
    {
      title: '',
      key: 'actions',
      width: 240,
      align: 'right',
      render: (a) =>
        h(
          'div',
          { class: 'account-actions' },
          actionButtons(a, a.id === activeId.value, [actions, t])
        )
    }
  ])
}
