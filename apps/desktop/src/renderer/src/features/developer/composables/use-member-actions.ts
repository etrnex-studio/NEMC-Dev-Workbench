import { useI18n } from 'vue-i18n'
import { useDialog } from 'naive-ui'
import type { Result } from '@workbench/shared'
import type { MemberView } from '../../../../../shared/dto/developer'
import { useRequest } from '../../../composables/use-request'
import { developerApi } from '../developer-api'

interface Confirm {
  title: string
  content: string
  call: () => Promise<Result<null>>
  success: string
}

/** 协作成员的行内写操作：每一项都先确认，成功后刷新列表。 */
export function useMemberActions(reload: () => Promise<unknown>) {
  const { t } = useI18n()
  const dialog = useDialog()
  const { run } = useRequest()

  function confirm(c: Confirm): void {
    dialog.warning({
      title: c.title,
      content: c.content,
      positiveText: t('developer.members.confirm.ok'),
      negativeText: t('common.cancel'),
      onPositiveClick: async () => {
        const done = await run(c.call, c.success)
        if (done !== undefined) await reload()
      }
    })
  }

  return {
    remove: (m: MemberView) =>
      confirm({
        title: t('developer.members.confirm.removeTitle'),
        content: t('developer.members.confirm.remove', { name: m.nickname }),
        call: () => developerApi.removeMember(m.key),
        success: t('developer.members.removed')
      }),
    // 网页端撤销邀请不确认；撤销同样调用删除接口，这里与删除一样先确认
    revoke: (m: MemberView) =>
      confirm({
        title: t('developer.members.confirm.revokeTitle'),
        content: t('developer.members.confirm.revoke', { name: m.nickname }),
        call: () => developerApi.removeMember(m.key),
        success: t('developer.members.revoked')
      }),
    requestAuth: (m: MemberView, notice: string) =>
      confirm({
        title: t('developer.members.confirm.authTitle'),
        content: notice || t('developer.members.confirm.authTitle'),
        call: () => developerApi.requestMemberAuth(m.key),
        success: t('developer.members.authSent')
      }),
    toggleSelfCore: (core: boolean) =>
      confirm({
        title: t('developer.members.selfCoreTitle'),
        content: core ? t('developer.members.selfCoreOn') : t('developer.members.selfCoreOff'),
        call: () => developerApi.setSelfCore(core),
        success: t('developer.members.done')
      })
  }
}

export type MemberActions = ReturnType<typeof useMemberActions>
