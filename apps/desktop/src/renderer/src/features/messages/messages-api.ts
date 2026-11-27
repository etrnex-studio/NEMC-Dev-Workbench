import type { DevFeedbackForm, MailQuery } from '../../../../shared/dto/community'
import { invoke } from '../../ipc/invoke'

/** 系统消息与问题与反馈中心的 IPC 调用；组件只通过这里访问主进程。 */
export const messagesApi = {
  mails: (query: MailQuery) => invoke('community:mail-list', query),
  counts: () => invoke('community:mail-counts', null),
  /** 平台可能在打开详情时置为已读，只在用户选中邮件时调用。 */
  detail: (id: string) => invoke('community:mail-detail', { id }),
  /** ids 为空时全部标为已读。 */
  markRead: (ids: string[]) => invoke('community:mail-read', { ids }),
  remove: (ids: string[]) => invoke('community:mail-delete', { ids }),
  faq: () => invoke('community:faq', null),
  submit: (form: DevFeedbackForm) => invoke('community:support-submit', form),
  continueFeedback: (feedbackId: string, desc: string) =>
    invoke('community:support-continue', { feedbackId, desc }),
  history: (feedbackId: string) => invoke('community:support-history', { feedbackId }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
