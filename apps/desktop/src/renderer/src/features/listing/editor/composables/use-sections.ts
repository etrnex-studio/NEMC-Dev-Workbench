import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { SectionId } from '../model/validate'
import type { Visibility } from '../model/visibility'
import type { EditorState } from './use-editor-state'

/** 新版按分区子表单排列；旧版是单页卡片，资源管理在详情之前，没有攻略。 */
const NEW_ORDER: readonly SectionId[] = [
  'basic',
  'price',
  'detail',
  'guide',
  'summary',
  'online',
  'resource',
  'images',
  'video'
]
const LEGACY_ORDER: readonly SectionId[] = [
  'basic',
  'price',
  'resource',
  'online',
  'detail',
  'summary',
  'images',
  'video'
]

const VISIBLE: Partial<Record<SectionId, (v: Visibility) => boolean>> = {
  guide: (v) => v.guide,
  online: (v) => v.online,
  images: (v) => v.images,
  video: (v) => v.video
}

/** 当前显示的分区与标题。 */
export function useSections(state: EditorState) {
  const { t } = useI18n()
  const ids = computed(() =>
    (state.env.variant === 'new' ? NEW_ORDER : LEGACY_ORDER).filter(
      (id) => VISIBLE[id]?.(state.vis.value) ?? true
    )
  )
  const title = (id: SectionId): string => {
    if (state.env.variant === 'legacy') return t(`editor.legacySections.${id}`)
    if (id === 'guide') return t('editor.sections.guideCount', { count: state.form.guides.length })
    return t(`editor.sections.${id}`)
  }
  const sections = computed(() => ids.value.map((id) => ({ id, title: title(id) })))
  const invalid = computed(
    () => new Set(state.touched.value ? state.issues.value.map((i) => i.section) : [])
  )
  return { ids, sections, invalid }
}
