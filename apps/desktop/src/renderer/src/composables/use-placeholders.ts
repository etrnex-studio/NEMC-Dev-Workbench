import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialog, useMessage } from 'naive-ui'
import {
  placeholderImage,
  placeholderVideo,
  type PlaceholderText
} from '../components/domain/placeholder-media'

/** 一个图片位：尺寸、是否已有图片，以及把生成的图片交给调用方上传的函数（失败时返回 undefined）。 */
export interface PlaceholderSlot {
  readonly width: number
  readonly height: number
  readonly filled: boolean
  readonly upload: (bytes: Uint8Array, fileName: string) => Promise<unknown>
}

type Choice = 'all' | 'empty' | null
type Translate = (key: string) => string

function askOverwrite(dialog: ReturnType<typeof useDialog>, t: Translate): Promise<Choice> {
  return new Promise((resolve) => {
    dialog.warning({
      title: t('placeholder.overwriteTitle'),
      content: t('placeholder.overwrite'),
      positiveText: t('placeholder.all'),
      negativeText: t('placeholder.emptyOnly'),
      onPositiveClick: () => resolve('all'),
      onNegativeClick: () => resolve('empty'),
      // 关闭或按 Esc 时取消；已经选择过时这里的 resolve 不再生效
      onAfterLeave: () => resolve(null)
    })
  })
}

/** 标题的候选：单个名称，或按优先级排列的几个名称。 */
export type PlaceholderNames = string | readonly string[]

const pickName = (names: PlaceholderNames): string =>
  (typeof names === 'string' ? [names] : names).map((n) => n.trim()).find(Boolean) ?? ''

async function uploadImageSlots(
  targets: readonly PlaceholderSlot[],
  caption: PlaceholderText
): Promise<number> {
  let done = 0
  let next = 0
  const worker = async (): Promise<void> => {
    while (next < targets.length) {
      const i = next++
      const slot = targets[i] as PlaceholderSlot
      const bytes = await placeholderImage(slot, caption)
      const fileName = `placeholder-${i + 1}-${slot.width}x${slot.height}.png`
      if ((await slot.upload(bytes, fileName)) !== undefined) done += 1
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, targets.length) }, worker))
  return done
}

/**
 * 一键生成占位素材：以组件名称为标题，生成后并发交给调用方的上传函数。
 * 已有图片时先询问全部替换还是只补空位；上传与校验沿用各页面原有的流程。
 */
export function usePlaceholders() {
  const { t } = useI18n()
  const dialog = useDialog()
  const message = useMessage()
  const busy = ref<'images' | 'video' | null>(null)

  // 名称来源按顺序取第一个非空的（各页面传入名称、资源包文件名等），都没有时为“未命名组件”
  const text = (names: PlaceholderNames, kind: 'image' | 'video'): PlaceholderText => ({
    title: pickName(names) || t('placeholder.untitled'),
    subtitle: t(kind === 'video' ? 'placeholder.videoSubtitle' : 'placeholder.imageSubtitle')
  })

  async function guarded(kind: 'images' | 'video', work: () => Promise<void>): Promise<void> {
    if (busy.value) return
    busy.value = kind
    try {
      await work()
    } catch (error) {
      message.error(t('placeholder.failed', { reason: String(error) }))
    } finally {
      busy.value = null
    }
  }

  async function images(name: PlaceholderNames, slots: readonly PlaceholderSlot[]): Promise<void> {
    let targets = slots
    if (slots.some((s) => s.filled)) {
      const choice = await askOverwrite(dialog, t)
      if (!choice) return
      if (choice === 'empty') targets = slots.filter((s) => !s.filled)
    }
    await guarded('images', async () => {
      const done = await uploadImageSlots(targets, text(name, 'image'))
      message.success(t('placeholder.imagesDone', { n: done }))
    })
  }

  /** 生成视频并上传；视频上传成功后再按 cover 生成封面。 */
  async function video(
    name: PlaceholderNames,
    upload: (bytes: Uint8Array, fileName: string) => Promise<boolean>,
    cover?: PlaceholderSlot
  ): Promise<void> {
    await guarded('video', async () => {
      const bytes = await placeholderVideo(text(name, 'video'))
      if (!(await upload(bytes, 'placeholder.mp4'))) return
      if (cover) {
        const image = await placeholderImage(cover, text(name, 'image'))
        await cover.upload(image, `placeholder-cover-${cover.width}x${cover.height}.png`)
      }
      message.success(t('placeholder.videoDone'))
    })
  }

  return { busy, images, video }
}
