import type {
  ComboActRequest,
  ComboFormInput,
  ComboListQuery,
  ComboOwnerAction,
  ComboPeItemQuery,
  GoodsAction,
  GoodsFormInput,
  GroupDraft,
  LobbyListQuery,
  LobbyWindowEdit,
  PersonaAction,
  PersonaFormInput,
  PersonaListQuery
} from '../../../../../shared/dto/resources'
import { NO_CATEGORY } from '../../../../../shared/editor-package'
import { invoke } from '../../../ipc/invoke'

/** 其他资源的 IPC 调用；组件只通过这里访问主进程。 */
export const resourcesApi = {
  context: () => invoke('resources:context', null),
  uploadImage: (image: { bytes: Uint8Array; fileName: string; width: number; height: number }) =>
    invoke('resources:upload-image', image),
  uploadVideo: () => invoke('resources:upload-video', null),
  uploadVideoData: (bytes: Uint8Array, fileName: string) =>
    invoke('resources:upload-video-data', { bytes, fileName }),
  /** 富文本插图：与编辑页共用上传通道，返回可预览的地址。 */
  uploadRichImage: () => invoke('editor:upload-file', { kind: 'rich', ...NO_CATEGORY }),
  uploadRichImageData: (input: { bytes: Uint8Array; fileName: string }) =>
    invoke('editor:upload-file-data', { kind: 'rich', ...NO_CATEGORY, ...input }),
  openExternal: (url: string) => invoke('app:open-external', { url })
}

export const comboApi = {
  list: (query: ComboListQuery) => invoke('combo:list', query),
  detail: (id: string, inviteToken?: string) => invoke('combo:detail', { id, inviteToken }),
  feedback: (id: string) => invoke('combo:feedback', { id }),
  peItems: (query: ComboPeItemQuery) => invoke('combo:pe-items', query),
  coreInfo: (itemId: string) => invoke('combo:core-info', { itemId }),
  create: (input: ComboFormInput) => invoke('combo:create', { input }),
  update: (id: string, input: ComboFormInput) => invoke('combo:update', { id, input }),
  applyReview: (id: string, text: string, confirmQueue: boolean) =>
    invoke('combo:apply-review', { id, text, confirmQueue }),
  act: (request: ComboActRequest) => invoke('combo:act', request),
  exempt: (id: string, reason: string) => invoke('combo:exempt', { id, reason }),
  toUnion: (id: string) => invoke('combo:to-union', { id }),
  ownerUnion: (id: string, action: ComboOwnerAction) => invoke('combo:owner-union', { id, action }),
  confirmUnion: (id: string, token: string) => invoke('combo:confirm-union', { id, token }),
  partnerItems: (id: string, change: { token: string; add?: string[]; remove?: string[] }) =>
    invoke('combo:partner-items', { id, ...change }),
  refreshLink: (id: string) => invoke('combo:refresh-link', { id })
}

export const lobbyApi = {
  list: (query: LobbyListQuery) => invoke('lobby:list', query),
  groups: (lobbyId: string) => invoke('lobby:groups', { lobbyId }),
  showWindow: (lobbyId: string) => invoke('lobby:show-window', { lobbyId }),
  stock: (lobbyId: string) => invoke('lobby:stock', { lobbyId }),
  goods: (lobbyId: string, goodsId: string) => invoke('lobby:goods', { lobbyId, goodsId }),
  saveGoods: (lobbyId: string, goodsId: string | null, input: GoodsFormInput) =>
    invoke('lobby:save-goods', { lobbyId, goodsId, input }),
  act: (lobbyId: string, action: GoodsAction, goodsIds: string[]) =>
    invoke('lobby:act', { lobbyId, action, goodsIds }),
  remove: (lobbyId: string, goodsIds: string[]) => invoke('lobby:remove', { lobbyId, goodsIds }),
  saveWindow: (lobbyId: string, edits: LobbyWindowEdit[], submit: boolean) =>
    invoke('lobby:save-window', { lobbyId, edits, submit }),
  scheduleWindow: (lobbyId: string, at: number | null) =>
    invoke('lobby:schedule-window', { lobbyId, at }),
  saveGroups: (lobbyId: string, groups: GroupDraft[]) =>
    invoke('lobby:save-groups', { lobbyId, groups })
}

export const personaApi = {
  list: (query: PersonaListQuery) => invoke('persona:list', query),
  detail: (id: string) => invoke('persona:detail', { id }),
  parts: (ids: string[]) => invoke('persona:parts', { ids }),
  candidates: (prefix: string, subTypeId: number) =>
    invoke('persona:candidates', { prefix, subTypeId }),
  save: (id: string | null, input: PersonaFormInput) => invoke('persona:save', { id, input }),
  act: (id: string, action: PersonaAction, appointAt?: number | null) =>
    invoke('persona:act', { id, action, appointAt }),
  remove: (id: string) => invoke('persona:remove', { id })
}
