import { computed, h, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NAvatar,
  NButton,
  NDropdown,
  NTag,
  NTooltip,
  type DataTableColumns,
  type DropdownOption
} from 'naive-ui'
import { CircleAlert, Ellipsis } from 'lucide-vue-next'
import type {
  MemberAuthStatus,
  MembersView,
  MemberStatus,
  MemberView
} from '../../../../../shared/dto/developer'
import StatusDot from '../../../components/base/StatusDot.vue'
import type { MemberActions } from './use-member-actions'

type Translate = ReturnType<typeof useI18n>['t']
type TagType = 'success' | 'error' | 'default'

const STATUS_TYPE: Readonly<Record<MemberStatus, TagType>> = {
  pending: 'default',
  accepted: 'success',
  rejected: 'error',
  unknown: 'default'
}

const AUTH_TYPE: Readonly<Record<MemberAuthStatus, TagType>> = {
  none: 'error',
  waiting: 'default',
  done: 'success',
  unknown: 'default'
}

export interface MemberHandlers {
  actions: MemberActions
  permission: (member: MemberView) => void
}

const tag = (type: TagType, text: string) =>
  h(NTag, { size: 'small', bordered: false, type }, () => text)

const plainStatus = (tone: 'success' | 'muted', text: string) =>
  h(
    'span',
    {
      style:
        'display:inline-flex;align-items:center;gap:6px;font-size:var(--nw-fs-xs);color:var(--nw-text-2);white-space:nowrap'
    },
    [h(StatusDot, { tone }), text]
  )

function memberCell(m: MemberView) {
  return h('div', { class: 'member-cell' }, [
    // NAvatar 有默认插槽时优先显示文字，有头像时不传插槽
    m.avatarUrl
      ? h(NAvatar, { size: 28, round: true, src: m.avatarUrl, objectFit: 'cover' })
      : h(NAvatar, { size: 28, round: true }, () => m.nickname.slice(0, 1)),
    h('b', m.nickname)
  ])
}

function authCell(m: MemberView, deadline: string, t: Translate) {
  const label = t(`developer.members.auth.${m.authStatus}`)
  const text =
    m.authStatus === 'done' ? plainStatus('success', label) : tag(AUTH_TYPE[m.authStatus], label)
  if (m.authStatus !== 'none' || !deadline) return text
  return h('span', { class: 'member-auth' }, [
    text,
    h(NTooltip, null, {
      trigger: () => h(CircleAlert, { size: 14, class: 'member-auth__hint' }),
      default: () => deadline
    })
  ])
}

/** 主动作放在行内，其余收进“更多”：已确认→权限设置，已拒绝→删除，等待确认→撤销。 */
function actionCell(m: MemberView, view: MembersView, deps: [MemberHandlers, Translate]) {
  const [{ actions, permission }, t] = deps
  const link = (label: string, onClick: () => void, type: 'primary' | 'error' = 'primary') =>
    h(NButton, { text: true, size: 'small', type, onClick }, () => t(label))
  if (m.status === 'pending')
    return link('developer.members.actions.revoke', () => actions.revoke(m))
  if (m.status !== 'accepted') {
    return link('developer.members.actions.remove', () => actions.remove(m), 'error')
  }
  const canAuth = view.config.authEnabled && m.authStatus === 'none'
  const options: DropdownOption[] = [
    ...(canAuth ? [{ key: 'auth', label: t('developer.members.actions.auth') }] : []),
    { key: 'remove', label: t('developer.members.actions.remove') }
  ]
  const select = (key: string) =>
    key === 'auth' ? actions.requestAuth(m, view.config.authNotice) : actions.remove(m)
  return h('div', { class: 'member-ops' }, [
    link('developer.members.actions.permission', () => permission(m)),
    h(NDropdown, { trigger: 'click', options, onSelect: select }, () =>
      h(NButton, { text: true, size: 'small', title: t('developer.members.actions.more') }, () =>
        h(Ellipsis, { size: 16 })
      )
    )
  ])
}

/** 协作成员表的列；实名状态列只在运营开关 auth_switch 打开时出现。 */
export function useMemberColumns(view: Ref<MembersView | null>, handlers: MemberHandlers) {
  const { t } = useI18n()
  const yesNo = (v: boolean) => (v ? t('developer.members.yes') : t('developer.members.no'))
  return computed<DataTableColumns<MemberView>>(() => {
    const v = view.value
    if (!v) return []
    const columns: DataTableColumns<MemberView> = [
      {
        title: t('developer.members.columns.member', { n: v.count }),
        key: 'nickname',
        minWidth: 180,
        render: memberCell
      },
      { title: t('developer.members.columns.core'), key: 'core', render: (m) => yesNo(m.core) },
      {
        title: t('developer.members.columns.developer'),
        key: 'developer',
        render: (m) => yesNo(m.developer)
      },
      {
        title: t('developer.members.columns.beta'),
        key: 'betaLogin',
        render: (m) => yesNo(m.betaLogin)
      },
      {
        title: t('developer.members.columns.status'),
        key: 'status',
        render: (m) => {
          const label = t(`developer.members.status.${m.status}`)
          return m.status === 'accepted'
            ? plainStatus('success', label)
            : tag(STATUS_TYPE[m.status], label)
        }
      }
    ]
    if (v.config.authEnabled) {
      columns.push({
        title: t('developer.members.columns.auth'),
        key: 'authStatus',
        render: (m) => authCell(m, v.config.authDeadline, t)
      })
    }
    columns.push({
      title: t('developer.members.columns.actions'),
      key: 'actions',
      width: 150,
      render: (m) => actionCell(m, v, [handlers, t])
    })
    return columns
  })
}
