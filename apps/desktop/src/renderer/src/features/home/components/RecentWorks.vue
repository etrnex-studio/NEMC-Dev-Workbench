<script setup lang="ts">
/** 最近作品：按提审时间取最近的组件，图标、名称、状态与类别，点击进入组件详情。 */
import { useI18n } from 'vue-i18n'
import { NButton, NCard } from 'naive-ui'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import LoadingSkeleton from '../../../components/base/LoadingSkeleton.vue'
import { ArrowRight } from 'lucide-vue-next'
import ItemThumb from '../../../components/domain/ItemThumb.vue'

export interface RecentWork {
  readonly id: string
  readonly name: string
  readonly iconUrl: string
  readonly statusLabel: string
  readonly statusTone: string
  readonly typeName: string
  readonly time: string
}

defineProps<{ items: readonly RecentWork[] | null }>()
const emit = defineEmits<{ open: [id: string]; all: [] }>()
const { t } = useI18n()
</script>

<template>
  <NCard size="small" class="works">
    <template #header>{{ t('home.worksTitle') }}</template>
    <template #header-extra>
      <NButton text size="small" class="works__all" icon-placement="right" @click="emit('all')">
        <template #icon><ArrowRight :size="14" /></template>
        {{ t('home.worksAll') }}
      </NButton>
    </template>
    <AsyncReveal :ready="items !== null">
      <template #placeholder>
        <div class="works__grid">
          <LoadingSkeleton :count="6" :height="64" />
        </div>
      </template>
      <div v-if="items?.length" v-nw-reflow class="works__grid">
        <button
          v-for="(w, i) in items"
          :key="w.id"
          type="button"
          class="work nw-pressable nw-rise"
          :style="{ '--i': i, '--tone': `var(--nw-${w.statusTone})` }"
          @click="emit('open', w.id)"
        >
          <ItemThumb :url="w.iconUrl" :name="w.name" :size="36" />
          <span class="work__text">
            <b>{{ w.name }}</b>
            <small>{{ [w.typeName, w.time].filter(Boolean).join(' · ') }}</small>
          </span>
          <span class="work__status"><i />{{ w.statusLabel }}</span>
        </button>
      </div>
      <p v-else class="works__empty">{{ t('home.worksEmpty') }}</p>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.works {
  overflow: hidden;
}

.works :deep(.n-card-header) {
  padding: 12px var(--nw-sp-4);
  border-bottom: 1px solid var(--nw-border);
}

.works :deep(.n-card-content) {
  padding: var(--nw-sp-2) var(--nw-sp-3);
}

.works__all {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.works__all:hover {
  color: var(--nw-text);
}

.works__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: var(--nw-sp-1) var(--nw-sp-2);
}

.work {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
  min-width: 0;
  padding: var(--nw-sp-2) 10px;
  border: 1px solid transparent;
  border-radius: var(--nw-radius-md);
  background: transparent;
  color: var(--nw-text);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--nw-dur-fast) var(--nw-ease),
    background-color var(--nw-dur-fast) var(--nw-ease);
}

.work:hover {
  border-color: var(--nw-border);
  background: color-mix(in srgb, var(--nw-bg-strong) 48%, transparent);
}

.work__text {
  flex: 1;
  display: grid;
  gap: 2px;
  min-width: 0;
}

.work__text b,
.work__text small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.work__text b {
  font-weight: 500;
}

.work__text small {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.work__status {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--tone);
  white-space: nowrap;
}

.work__status i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.works__empty {
  margin: 0;
  color: var(--nw-text-3);
}
</style>
