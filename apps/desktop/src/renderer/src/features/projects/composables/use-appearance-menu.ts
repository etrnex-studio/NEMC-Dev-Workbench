import { computed, h, ref, type VNodeChild } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DropdownOption } from 'naive-ui'
import type {
  ItemBackgroundImage,
  ItemBrief,
  PlatformImageRef
} from '../../../../../shared/dto/listing'
import type {
  AppearanceChange,
  ProjectCard,
  ProjectDetail
} from '../../../../../shared/dto/projects'
import ItemThumb from '../../../components/domain/ItemThumb.vue'
import { useRequest } from '../../../composables/use-request'
import { useItemBriefsStore } from '../../../stores/item-briefs.store'
import { COVER_GRADIENTS } from '../../../theme/tokens'
import { projectsApi } from '../projects-api'

type Translate = (key: string, params?: Record<string, unknown>) => string

function parseIntArg(raw: string | undefined): number | undefined {
  if (!raw) return undefined
  const num = Number(raw)
  return Number.isInteger(num) ? num : undefined
}

function parseImageRef(
  kind: string | undefined,
  value: string | undefined
): PlatformImageRef | null {
  if (!kind) return null
  if (kind === 'banner') return { kind: 'banner' }
  const num = parseIntArg(value)
  if (num === undefined) return null
  if (kind === 'slot') return { kind: 'slot', slotId: num }
  if (kind === 'video') return { kind: 'video-cover', index: num }
  return null
}

function platformChange(
  target: 'cover' | 'background',
  parts: readonly string[]
): AppearanceChange | null {
  const [componentId = '', kind, value] = parts
  if (!componentId) return null
  const image = parseImageRef(kind, value)
  if (kind && !image) return null
  return image
    ? { target, source: 'platform', componentId, image }
    : { target, source: 'platform', componentId }
}

/**
 * 菜单键：target:source[:参数...]
 * 例：cover:gradient:3、background:platform:<ID>:slot:1001、background:platform:<ID>:banner、background:platform:<ID>:video:0
 */
export function appearanceChangeOf(key: string): AppearanceChange | null {
  const [target, source, ...rest] = key.split(':')
  if (target === 'background') {
    if (source === 'file' || source === 'default') return { target, source }
    return source === 'platform' ? platformChange(target, rest) : null
  }
  if (target !== 'cover') return null
  if (source === 'gradient') return { target, source, preset: Number(rest[0] ?? '') }
  if (source === 'platform') return platformChange(target, rest)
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

/** 背景候选图选项：16:9 缩略图与来源名称。 */
const previewLabel =
  (url: string, text: string): (() => VNodeChild) =>
  () =>
    h('span', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, [
      h('img', {
        src: url,
        alt: '',
        decoding: 'async',
        style: {
          width: '48px',
          height: '27px',
          objectFit: 'cover',
          borderRadius: '4px',
          border: '1px solid var(--nw-border)',
          background: 'var(--nw-bg-subtle)',
          flexShrink: 0
        }
      }),
      h('span', null, text)
    ])

function platformCoverOption(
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

interface BackgroundMenuContext {
  readonly t: Translate
  readonly briefs: ReadonlyMap<string, ItemBrief>
  readonly loading: boolean
}

function backgroundKeyOf(id: string, image: ItemBackgroundImage): string {
  if (image.kind === 'slot') return `background:platform:${id}:slot:${image.slotId}`
  if (image.kind === 'banner') return `background:platform:${id}:banner`
  return `background:platform:${id}:video:${image.index}`
}

function renderBackgroundImages(
  id: string,
  images: readonly ItemBackgroundImage[],
  t: Translate
): DropdownOption[] {
  const slots = images.filter((i) => i.kind === 'slot')
  const extras = images.filter((i) => i.kind !== 'slot')
  const videoCount = extras.filter((i) => i.kind === 'video-cover').length
  let videoOrdinal = 0
  const slotOptions: DropdownOption[] = slots.map((image, i) => ({
    key: backgroundKeyOf(id, image),
    label: previewLabel(image.url, t('projects.appearance.carouselSlot', { n: i + 1 }))
  }))
  const extraOptions: DropdownOption[] = extras.map((image) => {
    const text =
      image.kind === 'banner'
        ? t('projects.appearance.bannerImage')
        : videoCount > 1
          ? t('projects.appearance.videoCoverIndexed', { n: ++videoOrdinal })
          : t('projects.appearance.videoCover')
    return { key: backgroundKeyOf(id, image), label: previewLabel(image.url, text) }
  })
  if (slotOptions.length > 0 && extraOptions.length > 0) {
    return [
      ...slotOptions,
      { type: 'divider', key: `background:extra-divider:${id}` },
      ...extraOptions
    ]
  }
  return [...slotOptions, ...extraOptions]
}

function backgroundChildrenFor(id: string, ctx: BackgroundMenuContext): DropdownOption[] {
  const brief = ctx.briefs.get(id)
  if (brief && brief.backgroundImages.length > 0) {
    return renderBackgroundImages(id, brief.backgroundImages, ctx.t)
  }
  if (ctx.loading) {
    return [
      {
        key: `background:loading:${id}`,
        label: ctx.t('projects.appearance.loadingPlatformImages'),
        disabled: true
      }
    ]
  }
  if (brief) {
    return [
      {
        key: `background:empty:${id}`,
        label: ctx.t('projects.appearance.noPlatformImages'),
        disabled: true
      }
    ]
  }
  return [
    {
      key: `background:platform:${id}`,
      label: ctx.t('projects.appearance.backgroundPlatformFirst')
    }
  ]
}

function platformBackgroundOption(
  ids: readonly string[],
  ctx: BackgroundMenuContext
): DropdownOption {
  const label = ctx.t('projects.appearance.backgroundPlatform')
  if (ids.length === 0) return { key: 'background:platform', label, disabled: true }
  if (ids.length === 1) {
    return {
      key: 'background:platform',
      label,
      children: backgroundChildrenFor(ids[0] ?? '', ctx)
    }
  }
  return {
    key: 'background:platform',
    label,
    children: ids.map((id) => ({
      key: `background:platform-item:${id}`,
      label: componentLabel(ctx.briefs.get(id), id),
      children: backgroundChildrenFor(id, ctx)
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
    platformCoverOption(t, p.componentIds, briefs),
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

/** 背景的选项：文件、关联组件图片（轮播图、首页轮播推广图、视频封面）与默认封面效果。 */
export function buildBackgroundOptions(
  ids: readonly string[],
  ctx: BackgroundMenuContext
): DropdownOption[] {
  return [
    { key: 'background:file', label: ctx.t('projects.appearance.fromFile') },
    platformBackgroundOption(ids, ctx),
    { type: 'divider', key: 'background:divider' },
    { key: 'background:default', label: ctx.t('projects.appearance.backgroundDefault') }
  ]
}

/**
 * 封面与背景菜单：封面可选文件、包图标、平台组件图标、预设渐变或默认；
 * 背景可选文件、关联组件图片（轮播图、推广图、视频封面）或默认的封面效果。修改成功后交回最新的详情。
 */
export function useAppearanceMenu(
  project: { readonly value: ProjectCard | null },
  changed: (detail: ProjectDetail) => void
) {
  const { t } = useI18n()
  const { run } = useRequest()
  const briefsStore = useItemBriefsStore()
  const loadingBriefs = ref(false)
  const busy = ref(false)

  async function loadBriefs(): Promise<void> {
    const ids = project.value?.componentIds ?? []
    if (ids.length === 0) return
    loadingBriefs.value = true
    try {
      await briefsStore.ensure(ids)
    } finally {
      loadingBriefs.value = false
    }
  }

  const cover = computed<DropdownOption[]>(() =>
    project.value ? coverOptions(t, project.value, briefsStore.briefs) : []
  )
  const background = computed<DropdownOption[]>(() =>
    project.value
      ? buildBackgroundOptions(project.value.componentIds, {
          t,
          briefs: briefsStore.briefs,
          loading: loadingBriefs.value
        })
      : []
  )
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
    const change = appearanceChangeOf(String(key))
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
