/** 手机版其他资源：整合包、联机大厅商品、个性化皮肤的 IPC 契约与通道白名单。 */
import type {
  ComboActRequest,
  ComboCoreInfoView,
  ComboDetailView,
  ComboFormInput,
  ComboListQuery,
  ComboOwnerAction,
  ComboPeItem,
  ComboPeItemQuery,
  ComboRow,
  ComboShareLink,
  GoodsAction,
  GoodsDetailView,
  GoodsFormInput,
  GoodsGroup,
  GoodsRow,
  GroupDraft,
  LobbyListQuery,
  LobbyRow,
  LobbyShowWindow,
  LobbyWindowEdit,
  Page,
  PersonaAction,
  PersonaDetailView,
  PersonaFormInput,
  PersonaListQuery,
  PersonaPart,
  PersonaRow,
  PersonaSaved,
  ResourceReviewOutcome,
  ResourcesContextView,
  ResourceUploadedImage,
  ResourceUploadedVideo
} from '../../dto/resources'

interface ImageUpload {
  bytes: Uint8Array
  fileName: string
  width: number
  height: number
}

type Lobby = { lobbyId: string }

export interface ResourcesContract {
  'resources:context': { request: null; response: ResourcesContextView }
  'resources:upload-image': { request: ImageUpload; response: ResourceUploadedImage }
  'resources:upload-video': { request: null; response: ResourceUploadedVideo }
  /** 界面生成的视频（例如占位视频），与选择的文件走同样的校验。 */
  'resources:upload-video-data': {
    request: { bytes: Uint8Array; fileName: string }
    response: ResourceUploadedVideo
  }
  'combo:list': { request: ComboListQuery; response: Page<ComboRow> }
  'combo:detail': { request: { id: string; inviteToken?: string }; response: ComboDetailView }
  'combo:feedback': { request: { id: string }; response: string }
  'combo:pe-items': { request: ComboPeItemQuery; response: Page<ComboPeItem> }
  'combo:core-info': { request: { itemId: string }; response: ComboCoreInfoView }
  'combo:create': { request: { input: ComboFormInput }; response: { id: string } }
  'combo:update': { request: { id: string; input: ComboFormInput }; response: null }
  'combo:apply-review': {
    request: { id: string; text: string; confirmQueue: boolean }
    response: ResourceReviewOutcome
  }
  'combo:act': { request: ComboActRequest; response: null }
  'combo:exempt': { request: { id: string; reason: string }; response: null }
  'combo:to-union': { request: { id: string }; response: ComboShareLink }
  'combo:owner-union': { request: { id: string; action: ComboOwnerAction }; response: null }
  'combo:confirm-union': { request: { id: string; token: string }; response: null }
  'combo:partner-items': {
    request: { id: string; token: string; add?: string[]; remove?: string[] }
    response: null
  }
  'combo:refresh-link': { request: { id: string }; response: ComboShareLink }
  'lobby:list': { request: LobbyListQuery; response: Page<LobbyRow> }
  'lobby:groups': { request: Lobby; response: GoodsGroup[] }
  'lobby:show-window': { request: Lobby; response: LobbyShowWindow }
  'lobby:stock': { request: Lobby; response: GoodsRow[] }
  'lobby:goods': { request: Lobby & { goodsId: string }; response: GoodsDetailView }
  'lobby:save-goods': {
    request: Lobby & { goodsId: string | null; input: GoodsFormInput }
    response: null
  }
  'lobby:act': { request: Lobby & { action: GoodsAction; goodsIds: string[] }; response: null }
  'lobby:remove': { request: Lobby & { goodsIds: string[] }; response: null }
  'lobby:save-window': {
    request: Lobby & { edits: LobbyWindowEdit[]; submit: boolean }
    response: null
  }
  'lobby:schedule-window': { request: Lobby & { at: number | null }; response: null }
  'lobby:save-groups': { request: Lobby & { groups: GroupDraft[] }; response: GoodsGroup[] }
  'persona:list': { request: PersonaListQuery; response: Page<PersonaRow> }
  'persona:detail': { request: { id: string }; response: PersonaDetailView }
  'persona:parts': { request: { ids: string[] }; response: PersonaPart[] }
  'persona:candidates': { request: { prefix: string; subTypeId: number }; response: PersonaPart[] }
  'persona:save': {
    request: { id: string | null; input: PersonaFormInput }
    response: PersonaSaved
  }
  'persona:act': {
    request: { id: string; action: PersonaAction; appointAt?: number | null }
    response: null
  }
  'persona:remove': { request: { id: string }; response: null }
}

export const RESOURCES_CHANNELS = [
  'resources:context',
  'resources:upload-image',
  'resources:upload-video',
  'resources:upload-video-data',
  'combo:list',
  'combo:detail',
  'combo:feedback',
  'combo:pe-items',
  'combo:core-info',
  'combo:create',
  'combo:update',
  'combo:apply-review',
  'combo:act',
  'combo:exempt',
  'combo:to-union',
  'combo:owner-union',
  'combo:confirm-union',
  'combo:partner-items',
  'combo:refresh-link',
  'lobby:list',
  'lobby:groups',
  'lobby:show-window',
  'lobby:stock',
  'lobby:goods',
  'lobby:save-goods',
  'lobby:act',
  'lobby:remove',
  'lobby:save-window',
  'lobby:schedule-window',
  'lobby:save-groups',
  'persona:list',
  'persona:detail',
  'persona:parts',
  'persona:candidates',
  'persona:save',
  'persona:act',
  'persona:remove'
] as const satisfies readonly (keyof ResourcesContract)[]
