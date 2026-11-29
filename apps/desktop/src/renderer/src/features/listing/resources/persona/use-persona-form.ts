import { computed, reactive, ref, shallowRef, type ComputedRef } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type {
  PersonaDetailView,
  PersonaFormInput,
  PersonaPart,
  ResourceImageSlot,
  ResourcesContextView
} from '../../../../../../shared/dto/resources'
import { richEmpty } from '../../../../components/domain/rich/rich-length'
import { useRequest } from '../../../../composables/use-request'
import { personaApi, resourcesApi } from '../resources-api'
import { personaSlots } from './persona-format'

export type PersonaBlock = 'basic' | 'info' | 'images'

function createState() {
  return {
    context: shallowRef<ResourcesContextView | null>(null),
    detail: shallowRef<PersonaDetailView | null>(null),
    parts: shallowRef<PersonaPart[]>([]),
    form: reactive({
      name: '',
      recommended: false,
      priceType: '',
      price: 0,
      chargeDesc: '',
      rarity: null as number | null,
      dyeing: '',
      descriptionHtml: ''
    }),
    selectedParts: ref<Record<number, string | null>>({}),
    images: reactive<Record<number, { url: string; name: string }>>({}),
    // 编辑已有套装时三块先锁定，点“更新”后才可编辑
    locked: reactive({ basic: false, info: false, images: false }),
    loading: ref(false),
    saving: ref(false)
  }
}

type State = ReturnType<typeof createState>
type Slots = ComputedRef<ResourceImageSlot[]>

function fill(state: State, slots: Slots, d: PersonaDetailView): void {
  const { form, images, locked } = state
  Object.assign(form, {
    name: d.name,
    recommended: d.recommended,
    priceType: d.priceType,
    price: d.price,
    chargeDesc: d.chargeDesc,
    rarity: d.rarity,
    dyeing: d.dyeing,
    descriptionHtml: d.descriptionHtml
  })
  state.selectedParts.value = Object.fromEntries(state.parts.value.map((p) => [p.subTypeId, p.id]))
  const first = slots.value[0]
  if (first) images[first.id] = { url: d.iconUrl, name: '' }
  Object.assign(locked, { basic: true, info: true, images: true })
}

/** 只有第一张图作为套装图标；没有槽位时沿用原图标。 */
function iconUrl(state: State, slots: Slots): string {
  const first = slots.value[0]
  return first ? (state.images[first.id]?.url ?? '') : (state.detail.value?.iconUrl ?? '')
}

/** 按网页端顺序校验，返回失败的区块与提示键。 */
function validate(state: State, slots: Slots): { block: PersonaBlock; key: string } | null {
  const { form, images } = state
  if (!form.name.trim()) return { block: 'basic', key: 'name' }
  if (!form.priceType) return { block: 'basic', key: 'price' }
  if (!form.chargeDesc.trim()) return { block: 'basic', key: 'chargeDesc' }
  if (richEmpty(form.descriptionHtml)) return { block: 'info', key: 'info' }
  const missing = slots.value.some((s) => s.required && !images[s.id]?.url)
  if (missing || !iconUrl(state, slots)) return { block: 'images', key: 'images' }
  return null
}

function toInput(state: State, slots: Slots): PersonaFormInput {
  const { form } = state
  const partIds = Object.values(state.selectedParts.value).filter((v): v is string => Boolean(v))
  return {
    ...form,
    name: form.name.trim(),
    chargeDesc: form.chargeDesc.trim(),
    iconUrl: iconUrl(state, slots),
    partIds,
    gameHost: state.detail.value?.gameHost ?? ''
  }
}

/** 个性化皮肤编辑页的表单状态、校验与保存（pe-resources.md 三 §4、§5）。 */
export function usePersonaForm(id: () => string) {
  const { t } = useI18n()
  const message = useMessage()
  const router = useRouter()
  const { run } = useRequest()
  const state = createState()
  const isNew = computed(() => id() === 'new')
  const slots = computed(() => personaSlots(state.context.value?.consts))

  async function load(): Promise<void> {
    state.loading.value = true
    try {
      const [context, d] = await Promise.all([
        run(() => resourcesApi.context()),
        isNew.value ? Promise.resolve(undefined) : run(() => personaApi.detail(id()))
      ])
      state.context.value = context ?? null
      if (isNew.value || !d) return
      state.parts.value = (await run(() => personaApi.parts([...d.partIds]))) ?? []
      state.detail.value = d
      fill(state, slots, d)
    } finally {
      state.loading.value = false
    }
  }

  /** 保存；校验失败时解锁该区块并返回它，供页面滚动过去。 */
  async function save(): Promise<PersonaBlock | null> {
    const failure = validate(state, slots)
    if (failure) {
      state.locked[failure.block] = false
      message.warning(t(`resources.persona.edit.required.${failure.key}`))
      return failure.block
    }
    state.saving.value = true
    try {
      const saved = await run(() =>
        personaApi.save(isNew.value ? null : id(), toInput(state, slots))
      )
      if (!saved) return null
      // 平台以 item error 拒绝但已创建时没有 ID，回到列表
      const fallback = saved.id ? 'resources.common.saved' : 'resources.persona.edit.created'
      message.success(saved.notice || t(fallback))
      await router.replace(
        saved.id
          ? { name: 'listingPersonaDetail', params: { id: saved.id } }
          : { name: 'listingPersona' }
      )
      return null
    } finally {
      state.saving.value = false
    }
  }

  return { ...state, isNew, slots, load, save }
}
