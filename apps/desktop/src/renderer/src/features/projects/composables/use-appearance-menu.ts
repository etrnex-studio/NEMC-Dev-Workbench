import { isOk } from '@workbench/shared'
import { computed, h, ref, type VNodeChild } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DropdownOption } from 'naive-ui'
import type { ItemBrief } from '../../../../../shared/dto/listing'
import type {
  AppearanceChange,
  ProjectCard,
  ProjectDetail
} from '../../../../../shared/dto/projects'
import ItemThumb from '../../../components/domain/ItemThumb.vue'
import { useRequest } from '../../../composables/use-request'
import { COVER_GRADIENTS } from '../../../theme/tokens'
import { listingApi } from '../../../domains/listing/listing-api'
import { projectsApi } from '../projects-api'

/** 菜单键：target:source[:参数]，例如 cover:gradient:3、cover:platform:<组件 ID>。 */
function changeOf(key: string): AppearanceChange | null {
  const [target, source, arg = ''] = key.split(':')
  if (target === 'background') {
    return source === 'file' || source === 'default' ? { target, source } : null
  }
  if (target !== 'cover') return null
  if (source === 'gradient') return { target, source, preset: Number(arg) }
  if (source === 'platform') return { target, source, componentId: arg }
  return source === 'file' || source === 'pack' || source === 'default' ? { target, source } : null
}

const swatch = (preset: number): VNodeChild => {
  const [from, to] = COVER_GRADIENTS[preset] ?? ['', '']
  return h('span', {
    style: {
      display: 'inline-block',
      width: '44px',
      height: '16px',
      borderRadius: '4px',
      background: `linear-gradient(135deg, ${from}, ${to})`
    }
  })
}

/** 组件卡片：缩略图与名称（二级菜单中列出关联的组件）。 */
const componentLabel =
  (brief: ItemBrief | undefined, id: string): (() => VNodeChild) =>
  () =>
    h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, [
      h(ItemThumb, { url: brief?.iconUrl ?? '', name: brief?.name ?? id, size: 24 }),
      h('span', null, brief?.name ?? id)
    ])

type Translate = (key: string) => string

function platformOption(
  t: Translate,
  ids: readonly string[],
  briefs: ReadonlyMap<string, ItemBrief>
): DropdownOption {
  const label = t('projects.appearance.coverPlatform')
  if (ids.length <= 1) return { key: `cover:platform:${ids[0] ?? ''}`, label, disabled: !ids[0] }
  return {
    key: 'cover:platform',
    label,
    children: ids.map((id) => ({
      key: `cover:platform:${id}`,
      label: componentLabel(briefs.get(id), id)
    }))
  }
}

/** 封面的选项：文件、包图标、平台组件图标、预设渐变与默认。 */
function coverOptions(
  t: Translate,
  p: ProjectCard,
  briefs: ReadonlyMap<string, ItemBrief>
): DropdownOption[] {
  return [
    { key: 'cover:file', label: t('projects.appearance.fromFile') },
    {
      key: 'cover:pack',
      label: t('projects.appearance.coverPack'),
      disabled: !p.appearance.hasPackIcon
    },
    platformOption(t, p.componentIds, briefs),
    {
      key: 'cover:gradient',
      label: t('projects.appearance.coverGradient'),
      children: COVER_GRADIENTS.map((_, i) => ({
        key: `cover:gradient:${i}`,
        label: () => swatch(i)
      }))
    },
    { type: 'divider', key: 'cover:divider' },
    { key: 'cover:default', label: t('projects.appearance.reset') }
  ]
}

const backgroundOptions = (t: Translate): DropdownOption[] => [
  { key: 'background:file', label: t('projects.appearance.fromFile') },
  { key: 'background:default', label: t('projects.appearance.backgroundDefault') }
]

/**
 * 封面与背景菜单：封面可选文件、包图标、平台组件图标（关联多个组件时展开为组件卡片）、预设渐变或默认；
 * 背景可选文件或默认的封面效果。修改成功后交回最新的详情。
 */
export function useAppearanceMenu(
  project: { readonly value: ProjectCard | null },
  changed: (detail: ProjectDetail) => void
) {
  const { t } = useI18n()
  const { run } = useRequest()
  const briefs = ref<ReadonlyMap<string, ItemBrief>>(new Map())
  const busy = ref(false)

  async function loadBriefs(): Promise<void> {
    const ids = project.value?.componentIds ?? []
    if (ids.length < 2) return
    const result = await listingApi.briefs([...ids])
    if (isOk(result)) briefs.value = new Map(result.value.map((b) => [b.id, b]))
  }

  const cover = computed<DropdownOption[]>(() =>
    project.value ? coverOptions(t, project.value, briefs.value) : []
  )
  const background = computed<DropdownOption[]>(() => backgroundOptions(t))
  /** 更多菜单里的两组二级菜单。 */
  const options = computed<DropdownOption[]>(() =>
    project.value
      ? [
          { key: 'cover', label: t('projects.appearance.cover'), children: cover.value },
          {
            key: 'background',
            label: t('projects.appearance.background'),
            children: background.value
          }
        ]
      : []
  )

  async function select(key: string | number): Promise<void> {
    const change = changeOf(String(key))
    const id = project.value?.id
    if (!change || !id) return
    busy.value = true
    try {
      const next = await run(
        () => projectsApi.appearance(id, change),
        t('projects.appearance.saved')
      )
      if (next) changed(next)
    } finally {
      busy.value = false
    }
  }

  return { options, cover, background, select, busy, loadBriefs }
}
