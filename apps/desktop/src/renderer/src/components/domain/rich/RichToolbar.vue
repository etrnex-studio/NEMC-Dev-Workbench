<script setup lang="ts">
/** 富文本工具栏：项目与网页端编辑器一致（字号、加粗、斜体、下划线、删除线、对齐、文字与背景颜色、链接、图片、预览）。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NSelect, NTooltip } from 'naive-ui'
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Eye,
  Highlighter,
  ImagePlus,
  Italic,
  Strikethrough,
  Underline
} from 'lucide-vue-next'
import RichLinkButton from './RichLinkButton.vue'
import RichSwatches from './RichSwatches.vue'
import { RICH_FORMATS, type RichToolset } from './rich-quill'

const props = defineProps<{
  toolset: RichToolset
  formats: Readonly<Record<string, unknown>>
  canImage: boolean
  imageBusy: boolean
  imageHint: string
  previewable: boolean
}>()
const emit = defineEmits<{
  format: [name: string, value: unknown]
  link: [href: string | null]
  image: []
  preview: []
}>()
const { t } = useI18n()

const has = (name: string) => RICH_FORMATS[props.toolset].includes(name)
const str = (name: string): string | null => {
  const value = props.formats[name]
  return typeof value === 'string' ? value : null
}

const MARKS = [
  { name: 'bold', icon: Bold },
  { name: 'italic', icon: Italic },
  { name: 'underline', icon: Underline },
  { name: 'strike', icon: Strikethrough }
] as const
const ALIGNS = [
  { value: '', icon: AlignLeft, key: 'left' },
  { value: 'center', icon: AlignCenter, key: 'center' },
  { value: 'right', icon: AlignRight, key: 'right' },
  { value: 'justify', icon: AlignJustify, key: 'justify' }
] as const
const marks = computed(() => MARKS.filter((m) => has(m.name)))
const sizeOptions = computed(() =>
  ['small', '', 'large', 'huge'].map((value) => ({
    value,
    label: t(`rich.size.${value || 'normal'}`)
  }))
)
</script>

<template>
  <div class="bar">
    <NSelect
      v-if="has('size')"
      class="bar__size"
      size="tiny"
      :value="str('size') ?? ''"
      :options="sizeOptions"
      :aria-label="t('rich.size.label')"
      @update:value="(v: string) => emit('format', 'size', v || false)"
    />
    <div class="bar__group">
      <NTooltip v-for="mark in marks" :key="mark.name" :delay="400">
        <template #trigger>
          <NButton
            size="tiny"
            :quaternary="!formats[mark.name]"
            :secondary="Boolean(formats[mark.name])"
            :type="formats[mark.name] ? 'primary' : 'default'"
            :aria-label="t(`rich.${mark.name}`)"
            @mousedown.prevent
            @click="emit('format', mark.name, !formats[mark.name])"
          >
            <template #icon><component :is="mark.icon" :size="14" /></template>
          </NButton>
        </template>
        {{ t(`rich.${mark.name}`) }}
      </NTooltip>
    </div>
    <div v-if="has('align')" class="bar__group">
      <NTooltip v-for="align in ALIGNS" :key="align.key" :delay="400">
        <template #trigger>
          <NButton
            size="tiny"
            :quaternary="(str('align') ?? '') !== align.value"
            :secondary="(str('align') ?? '') === align.value"
            :aria-label="t(`rich.align.${align.key}`)"
            @mousedown.prevent
            @click="emit('format', 'align', align.value || false)"
          >
            <template #icon><component :is="align.icon" :size="14" /></template>
          </NButton>
        </template>
        {{ t(`rich.align.${align.key}`) }}
      </NTooltip>
    </div>
    <div class="bar__group">
      <RichSwatches
        v-if="has('color')"
        :label="t('rich.color')"
        :value="str('color')"
        @pick="(v) => emit('format', 'color', v)"
      >
        <Baseline :size="14" />
      </RichSwatches>
      <RichSwatches
        v-if="has('background')"
        :label="t('rich.background')"
        :value="str('background')"
        @pick="(v) => emit('format', 'background', v)"
      >
        <Highlighter :size="14" />
      </RichSwatches>
      <RichLinkButton v-if="has('link')" :value="str('link')" @apply="(h) => emit('link', h)" />
    </div>
    <NTooltip :delay="400" :disabled="canImage">
      <template #trigger>
        <NButton
          size="tiny"
          quaternary
          :disabled="!canImage"
          :loading="imageBusy"
          @mousedown.prevent
          @click="emit('image')"
        >
          <template #icon><ImagePlus :size="14" /></template>
          {{ t('rich.image') }}
        </NButton>
      </template>
      {{ imageHint }}
    </NTooltip>
    <NButton v-if="previewable" size="tiny" quaternary @mousedown.prevent @click="emit('preview')">
      <template #icon><Eye :size="14" /></template>
      {{ t('rich.preview') }}
    </NButton>
    <span class="bar__end"><slot /></span>
  </div>
</template>

<style scoped>
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-1) var(--nw-sp-2);
  padding: var(--nw-sp-1) var(--nw-sp-2);
  border-bottom: 1px solid var(--nw-border);
}

.bar__size {
  width: 84px;
}

.bar__group {
  display: flex;
  gap: 2px;
  padding-right: var(--nw-sp-2);
  border-right: 1px solid var(--nw-border);
}

.bar__end {
  margin-left: auto;
}
</style>
