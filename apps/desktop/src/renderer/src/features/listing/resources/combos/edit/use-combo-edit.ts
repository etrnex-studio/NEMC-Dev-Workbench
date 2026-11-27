import { computed, reactive, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import type {
  ComboDetailView,
  ComboPeItem,
  ResourcesContextView
} from '../../../../../../../shared/dto/resources'
import { useLoader, useRequest } from '../../../../../composables/use-request'
import { comboApi, resourcesApi } from '../../resources-api'
import {
  emptyForm,
  formFromDetail,
  showListingCard,
  toFormInput,
  validateForm,
  type ComboForm,
  type FormItem,
  type FormSection
} from './combo-form'

function scrollToSection(section: FormSection): void {
  document
    .getElementById(`combo-sec-${section}`)
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/** 路由中的整合包 ID（new 为新建）与参与者的邀请令牌。 */
function useComboRoute() {
  const route = useRoute()
  const id = computed(() => {
    const value = String(route.params['id'] ?? 'new')
    return value === 'new' ? null : value
  })
  const inviteToken = computed(() =>
    typeof route.query['inviteToken'] === 'string' ? route.query['inviteToken'] : ''
  )
  return { id, inviteToken }
}

interface SaveDeps {
  readonly form: ComboForm
  readonly context: Ref<ResourcesContextView | null>
  readonly id: Ref<string | null>
  readonly listingCard: Ref<boolean>
}

/** 校验并保存，返回整合包 ID；新建成功后地址换成新 ID，留在编辑页。 */
function useComboSave(deps: SaveDeps) {
  const router = useRouter()
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const saving = ref(false)

  function check(ctx: ResourcesContextView): boolean {
    const problem = validateForm(deps.form, ctx, deps.listingCard.value)
    if (!problem) return true
    message.warning(t(problem.key, problem.params ?? {}))
    scrollToSection(problem.section)
    return false
  }

  async function send(ctx: ResourcesContextView): Promise<string | null> {
    const input = toFormInput(deps.form, ctx.consts.peChannels)
    const current = deps.id.value
    if (current) {
      const done = await run(() => comboApi.update(current, input))
      return done === undefined ? null : current
    }
    const created = await run(() => comboApi.create(input))
    if (!created) return null
    await router.replace({ name: 'listingComboEdit', params: { id: created.id } })
    return created.id
  }

  async function persist(): Promise<string | null> {
    const ctx = deps.context.value
    if (!ctx || !check(ctx)) return null
    saving.value = true
    try {
      return await send(ctx)
    } finally {
      saving.value = false
    }
  }

  async function save(): Promise<void> {
    if (!(await persist())) return
    message.success(t('resources.common.saved'))
    router.back()
  }

  return { saving, persist, save }
}

/** 整合包编辑页的状态：读取详情、校验、保存（新建 POST、已有 PUT）。 */
export function useComboEdit() {
  const { run } = useRequest()
  const context = useLoader(() => resourcesApi.context())
  const detail = ref<ComboDetailView | null>(null)
  const form = reactive<ComboForm>(emptyForm())
  const loading = ref(false)
  // 本次在工作台中由本人添加的资源；平台返回的行不读取开发者 ID，重新读取后靠它识别
  const mineIds = new Set<string>()
  const { id, inviteToken } = useComboRoute()
  const union = computed(() => detail.value?.union ?? null)
  const partner = computed(() => union.value !== null && detail.value?.isCreator === false)
  const listingCard = computed(() => showListingCard(detail.value))
  const token = computed(() => inviteToken.value || union.value?.shareToken || '')
  const saver = useComboSave({ form, context: context.data, id, listingCard })

  async function load(): Promise<void> {
    const current = id.value
    if (!current) return
    loading.value = true
    try {
      const value = await run(() => comboApi.detail(current, inviteToken.value || undefined))
      if (!value) return
      detail.value = value
      const next = formFromDetail(value)
      next.items = next.items.map((i) => (mineIds.has(i.id) ? { ...i, mine: true } : i))
      Object.assign(form, next)
    } finally {
      loading.value = false
    }
  }

  const markMine = (ids: readonly string[]) => ids.forEach((i) => mineIds.add(i))

  function addLocal(items: readonly ComboPeItem[]): void {
    markMine(items.map((i) => i.id))
    const developer = context.data.value?.user.nickname ?? ''
    const added: FormItem[] = items.map((i) => ({
      ...i,
      developer,
      confirmed: false,
      core: false,
      mine: true
    }))
    form.items = [...form.items, ...added]
  }

  return {
    ...saver,
    context,
    detail,
    form,
    loading,
    id,
    union,
    partner,
    listingCard,
    token,
    load,
    addLocal,
    markMine
  }
}

export type ComboEdit = ReturnType<typeof useComboEdit>
