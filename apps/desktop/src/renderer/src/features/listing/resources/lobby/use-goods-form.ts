import { computed, reactive, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { isOk } from '@workbench/shared'
import type {
  GoodsDetailView,
  GoodsFormInput,
  GoodsGroup,
  GoodsUploadInput,
  ResourcePriceType
} from '../../../../../../shared/dto/resources'
import { useRequest } from '../../../../composables/use-request'
import { lobbyApi, resourcesApi } from '../resources-api'
import { useGoodsLabels } from './goods-labels'

export interface ImageSlotState {
  readonly key: string
  readonly width: number
  readonly height: number
  readonly title: string
  url: string
  name: string
  /** 本次新上传的结果；没有更换时为 null。 */
  upload: GoodsUploadInput | null
}

// 联机大厅商品只用钻石与免费，前端再追加非卖品；当前为绿宝石时插入禁用的绿宝石
const SALE_TYPES = ['diamond', 'free']
const NOSALE: ResourcePriceType = { id: 'nosale', title: '', min: 0, max: 0, step: 10 }
const POINT: ResourcePriceType = { id: 'point', title: '', min: 10, max: 5000, step: 10 }

// 必填项按网页端的提示顺序校验
const REQUIRED = [
  ['name', 'name'],
  ['brief', 'brief'],
  ['command', 'command'],
  ['purchaseScenes', 'scene'],
  ['groupId', 'group'],
  ['chargeType', 'chargeType'],
  ['chargeDesc', 'chargeDesc'],
  ['info', 'info']
] as const

function emptyForm() {
  return {
    name: '',
    brief: '',
    command: '',
    price: 0,
    priceType: 'free',
    purchaseLimit: -1,
    purchaseScenes: [] as number[],
    groupId: '',
    chargeType: '',
    chargeDesc: '',
    info: ''
  }
}

function slot(key: string, size: readonly [number, number], title: string): ImageSlotState {
  return { key, width: size[0], height: size[1], title, url: '', name: '', upload: null }
}

/** 定价类型选项：配置中的钻石与免费，加上非卖品；当前为绿宝石时插入禁用的绿宝石。 */
function usePriceOptions(
  form: { priceType: string },
  priceTypes: Ref<readonly ResourcePriceType[]>
) {
  const labels = useGoodsLabels()
  return computed(() => {
    const configured = priceTypes.value.filter((p) => SALE_TYPES.includes(p.id))
    const list = configured.length
      ? configured
      : SALE_TYPES.map((id) => ({ id, title: '', min: 0, max: 99_999, step: 1 }))
    const options = [...list, NOSALE].map((p) => ({ ...p, disabled: false }))
    if (form.priceType === 'point') options.push({ ...POINT, disabled: true })
    return options.map((p) => ({ ...p, label: p.title || labels.priceTypeTitle(p.id) }))
  })
}

/** 商品编辑表单：读取配置、分类与详情，校验必填项并组装提交内容。 */
export function useGoodsForm(lobbyId: () => string, goodsId: () => string | null) {
  const { t } = useI18n()
  const { run } = useRequest()
  const form = reactive(emptyForm())
  const groups = ref<GoodsGroup[]>([])
  const priceTypes = ref<readonly ResourcePriceType[]>([])
  const chargeTypes = ref<readonly string[]>([])
  const images = ref<ImageSlotState[]>([
    slot('cover', [250, 250], t('resources.lobby.edit.cover')),
    ...[1, 2, 3].map((n) => slot(`slider${n}`, [400, 225], t('resources.lobby.edit.slider', { n })))
  ])

  const priceOptions = usePriceOptions(form, priceTypes)

  function fill(d: GoodsDetailView): void {
    const { cover, sliders, id: _id, purchaseScenes, ...rest } = d
    Object.assign(form, rest, { purchaseScenes: [...purchaseScenes] })
    const existing = [cover, ...sliders]
    images.value.forEach((s, i) => {
      s.url = existing[i]?.url ?? ''
      s.name = existing[i]?.title ?? ''
    })
  }

  async function load(): Promise<void> {
    const id = goodsId()
    const [context, groupList, detail] = await Promise.all([
      resourcesApi.context(),
      lobbyApi.groups(lobbyId()),
      id ? run(() => lobbyApi.goods(lobbyId(), id)) : Promise.resolve(undefined)
    ])
    if (isOk(context)) {
      priceTypes.value = context.value.consts.priceTypes
      chargeTypes.value = context.value.consts.chargeTypes
    }
    if (isOk(groupList)) groups.value = groupList.value
    if (detail) fill(detail)
  }

  /** 第一个未填写的必填项的提示；全部填写时为 null。 */
  function missing(): string | null {
    const found = REQUIRED.find(([field]) => {
      const value = form[field]
      return Array.isArray(value) ? value.length === 0 : !String(value).trim()
    })
    return found ? t(`resources.lobby.edit.required.${found[1]}`) : null
  }

  function toInput(): GoodsFormInput {
    // 复制成普通对象：响应式代理不能经由 IPC 传递
    const copy = (s: ImageSlotState | undefined) => (s?.upload ? { ...s.upload } : null)
    const [cover, ...sliders] = images.value
    return {
      ...form,
      purchaseScenes: [...form.purchaseScenes],
      cover: copy(cover),
      sliders: sliders.map(copy)
    }
  }

  return { form, groups, chargeTypes, images, priceOptions, load, missing, toInput }
}
