<script setup lang="ts">
/**
 * 页内查找栏（Ctrl+F）：输入即查找并高亮；Enter / F3 下一个，Shift+Enter / Shift+F3 上一个，Esc 关闭。
 * 显示“第几个 / 共几个”，没有匹配时输入框标红。
 */
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput } from 'naive-ui'
import { ChevronDown, ChevronUp, X } from 'lucide-vue-next'

const props = defineProps<{ count: number; index: number; open: boolean }>()
const query = defineModel<string>('query', { required: true })
const emit = defineEmits<{ next: []; previous: []; close: [] }>()
const { t } = useI18n()
const input = ref<InstanceType<typeof NInput> | null>(null)

const status = computed(() =>
  props.count
    ? t('devdocs.find.position', { n: props.index + 1, total: props.count })
    : t('devdocs.find.none')
)

/** 每次打开（包括已经打开时再按 Ctrl+F）都聚焦并选中输入框。 */
async function focus(): Promise<void> {
  await nextTick()
  input.value?.focus()
  input.value?.select()
}
defineExpose({ focus })
watch(
  () => props.open,
  (open) => open && void focus()
)

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
  else if (event.key === 'Enter' || event.key === 'F3') {
    event.preventDefault()
    if (event.shiftKey) emit('previous')
    else emit('next')
  }
}
</script>

<template>
  <div v-if="open" class="find" role="search">
    <NInput
      ref="input"
      v-model:value="query"
      size="small"
      class="find__input"
      :status="query.trim() && !count ? 'error' : undefined"
      :placeholder="t('devdocs.find.placeholder')"
      @keydown="onKeydown"
    />
    <span class="find__count">{{ query.trim() ? status : '' }}</span>
    <NButton
      quaternary
      size="small"
      :disabled="!count"
      :aria-label="t('devdocs.find.previous')"
      @click="emit('previous')"
    >
      <template #icon><ChevronUp :size="15" /></template>
    </NButton>
    <NButton
      quaternary
      size="small"
      :disabled="!count"
      :aria-label="t('devdocs.find.next')"
      @click="emit('next')"
    >
      <template #icon><ChevronDown :size="15" /></template>
    </NButton>
    <NButton quaternary size="small" :aria-label="t('devdocs.find.close')" @click="emit('close')">
      <template #icon><X :size="15" /></template>
    </NButton>
  </div>
</template>

<style scoped>
.find {
  position: absolute;
  top: var(--nw-sp-2);
  right: var(--nw-sp-5);
  z-index: 2;
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  padding: var(--nw-sp-1) var(--nw-sp-2);
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-overlay);
  box-shadow: 0 6px 16px var(--nw-shadow);
}

.find__input {
  width: 220px;
}

.find__count {
  min-width: 64px;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
  font-variant-numeric: tabular-nums;
  text-align: center;
}
</style>
