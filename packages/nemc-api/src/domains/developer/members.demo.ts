import { reject, type DemoRoute } from '../../demo/demo-router'
import {
  addMember,
  deleteMember,
  getMembers,
  putSubAccountAuth,
  searchMembers,
  setBetaLoginPermission,
  setCoreSwitch,
  setMemberPermission,
  setMemberRole
} from '../../endpoints/endpoints.gen'
import { asRecord, readFlag, readString } from '../../mapping/read'

/** 演示头像：8×8 像素风 SVG，颜色按序号变化，不引用任何真实素材。 */
export function demoAvatar(seed: number): string {
  const palette = ['#52a535', '#5b9bff', '#e3a93d', '#b892ff', '#4cc9d4', '#f0716a']
  const base = palette[seed % palette.length] ?? '#52a535'
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8" shape-rendering="crispEdges">' +
      `<rect width="8" height="8" fill="${base}"/><rect y="6" width="8" height="2" fill="#1b1d21" opacity=".35"/>` +
      `<rect x="2" y="${2 + (seed % 2)}" width="1" height="1" fill="#0e1b0a"/>` +
      `<rect x="5" y="${2 + (seed % 2)}" width="1" height="1" fill="#0e1b0a"/>` +
      '<rect x="3" y="5" width="2" height="1" fill="#0e1b0a"/></svg>'
  )}`
}

interface MemberRow {
  uid: string
  nickname: string
  head_img: string
  is_core: number
  is_developer: boolean
  beta_login_permission: boolean
  status: 'init' | 'accept' | 'reject'
  auth_status: 'not_auth' | 'wait_auth' | 'already_auth'
  develop_permission: boolean
  online_permission: boolean
  download_permission: boolean
}

const LIMIT = 50

// 这位成员在开启测试版登录或协作开发权限时返回 urs_invalid，用于演示不符合子账号条件的提示
const INELIGIBLE = '像素旅人'

type Seed = [string, Partial<MemberRow>]

const SEEDS: readonly Seed[] = [
  [
    '方块工匠',
    {
      is_core: 1,
      is_developer: true,
      beta_login_permission: true,
      auth_status: 'already_auth',
      develop_permission: true
    }
  ],
  [
    '红石小站',
    {
      is_developer: true,
      develop_permission: true,
      online_permission: true,
      download_permission: true
    }
  ],
  [INELIGIBLE, { auth_status: 'wait_auth' }],
  ['林间木屋', { status: 'init', auth_status: 'wait_auth' }],
  ['星河建筑师', { status: 'reject' }],
  ['苦力怕克星', { beta_login_permission: true, auth_status: 'already_auth' }],
  ['雪原信使', { status: 'init' }]
]

function row(index: number, nickname: string, patch: Partial<MemberRow> = {}): MemberRow {
  return {
    uid: `demo-member-${index}`,
    nickname,
    head_img: demoAvatar(index),
    is_core: 0,
    is_developer: false,
    beta_login_permission: false,
    status: 'accept',
    auth_status: 'not_auth',
    develop_permission: false,
    online_permission: false,
    download_permission: false,
    ...patch
  }
}

interface MembersState {
  members: MemberRow[]
  selfCore: boolean
  nextId: number
}

function readRoutes(state: MembersState): DemoRoute[] {
  return [
    {
      method: 'GET',
      path: getMembers.path(),
      handle: () => ({ count: state.members.length, data: state.members.map((m) => ({ ...m })) })
    },
    {
      method: 'POST',
      path: searchMembers.path(),
      handle: ({ body }) => {
        const nickname = readString(asRecord(body)['nickname']).trim()
        if (!nickname || nickname.includes('不存在')) return reject('not_found', '未找到该用户')
        return { nickname, head_img: demoAvatar(nickname.length) }
      }
    }
  ]
}

function inviteRoutes(state: MembersState): DemoRoute[] {
  return [
    {
      method: 'POST',
      path: addMember.path(),
      handle: ({ body }) => {
        const nickname = readString(asRecord(body)['nickname']).trim()
        if (state.members.some((m) => m.nickname === nickname)) {
          return reject('member_exists', '该成员已在协作列表中')
        }
        if (state.members.length >= LIMIT) return reject('member_limit', '协作成员已达上限')
        state.nextId += 1
        state.members.push(
          row(state.nextId, nickname, { status: 'init', head_img: demoAvatar(nickname.length) })
        )
        return {}
      }
    },
    {
      method: 'DELETE',
      path: deleteMember.path(':uid'),
      handle: ({ params }) => {
        state.members = state.members.filter((m) => m.uid !== params['uid'])
        return {}
      }
    },
    {
      method: 'POST',
      path: setCoreSwitch.path(),
      handle: ({ body }) => {
        state.selfCore = readFlag(asRecord(body)['is_core'])
        return {}
      }
    }
  ]
}

type Update = (member: MemberRow, body: Readonly<Record<string, unknown>>) => unknown

function memberRoute(state: MembersState, path: string, update: Update): DemoRoute {
  return {
    method: 'PUT',
    path,
    handle: ({ params, body }) => {
      const member = state.members.find((m) => m.uid === params['uid'])
      if (!member) return reject('member_not_found', '成员不存在')
      return update(member, asRecord(body)) ?? {}
    }
  }
}

const ineligible = (member: MemberRow, enabling: boolean) =>
  enabling && member.nickname === INELIGIBLE
    ? reject('urs_invalid', '该账号不符合子账号条件')
    : null

function permissionRoutes(state: MembersState): DemoRoute[] {
  return [
    memberRoute(state, setMemberRole.path(':uid', 'set_core'), (member, body) => {
      const core = readFlag(body['is_core'])
      if (core) for (const m of state.members) m.is_core = 0
      member.is_core = core ? 1 : 0
    }),
    memberRoute(state, setMemberRole.path(':uid', 'set_developer'), (member, body) => {
      const developer = readFlag(body['is_developer'])
      const refused = ineligible(member, developer)
      if (refused) return refused
      member.is_developer = developer
    }),
    memberRoute(state, setBetaLoginPermission.path(':uid'), (member, body) => {
      const enabled = readFlag(body['beta_login_permission'])
      const refused = ineligible(member, enabled)
      if (refused) return refused
      member.beta_login_permission = enabled
    }),
    memberRoute(state, setMemberPermission.path(':uid'), (member, body) => {
      member.develop_permission = readFlag(body['develop_permission'])
      member.online_permission = readFlag(body['online_permission'])
      member.download_permission = readFlag(body['download_permission'])
    }),
    memberRoute(state, putSubAccountAuth.path(':uid'), (member) => {
      member.auth_status = 'wait_auth'
    })
  ]
}

/** 协作成员：覆盖三种成员状态、三种实名状态、核心成员与各权限组合。 */
export function membersDemo() {
  const state: MembersState = {
    members: SEEDS.map(([nickname, patch], i) => row(i + 1, nickname, patch)),
    selfCore: false,
    nextId: SEEDS.length
  }
  return {
    routes: [...readRoutes(state), ...inviteRoutes(state), ...permissionRoutes(state)],
    userInfo: () => ({ is_core: state.selfCore ? 1 : 0 })
  }
}
