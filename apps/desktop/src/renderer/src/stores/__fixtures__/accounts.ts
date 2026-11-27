import type { AccountsView, AccountView } from '../../../../shared/dto/accounts'

/** 会话有效的虚构账号。 */
const accountView = (id: string): AccountView => ({
  id,
  name: id,
  nickname: id,
  alias: null,
  channel: 'domestic',
  method: 'cookie',
  createdAt: 0,
  lastUsedAt: 0,
  session: { state: 'active' },
  avatarUrl: '',
  developerLevel: ''
})

/** 有账号 a、b，当前为 activeId。 */
export const accountsView = (activeId: string): AccountsView => ({
  accounts: [accountView('a'), accountView('b')],
  activeId
})
