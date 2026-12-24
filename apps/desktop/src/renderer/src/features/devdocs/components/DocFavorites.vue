<script setup lang="ts">
/** 收藏栏：顶部展开的一行页签，点击打开，关闭按钮取消收藏。 */
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import {
  isNewDocsSection,
  type DocFavorite,
  type DocsSection
} from '../../../../../shared/dto/devdocs'

defineProps<{
  items: readonly DocFavorite[]
  current: string | null
  currentSection: DocsSection
}>()
const emit = defineEmits<{ open: [item: DocFavorite]; remove: [item: DocFavorite] }>()
const { t } = useI18n()

const sectionBadge = (section: DocsSection): string =>
  isNewDocsSection(section)
    ? t(`devdocs.sections.${section}`)
    : `${t('devdocs.sources.legacy')} · ${t(`devdocs.sections.${section}`)}`
</script>

<template>
  <div class="favs">
    <TransitionGroup v-if="items.length" name="nw-fade" tag="div" class="favs__list">
      <NTag
        v-for="item in items"
        :key="`${item.section}:${item.path}`"
        class="favs__item"
        :class="{ 'is-current': item.section === currentSection && item.path === current }"
        size="small"
        closable
        :bordered="false"
        @click="emit('open', item)"
        @close="emit('remove', item)"
      >
        <span class="favs__section">{{ sectionBadge(item.section) }}</span>
        {{ item.title }}
      </NTag>
    </TransitionGroup>
    <span v-else class="favs__empty">{{ t('devdocs.favorites.empty') }}</span>
  </div>
</template>

<style scoped>
.favs {
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
}

.favs__list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.favs__item {
  max-width: 320px;
  cursor: pointer;
}

.favs__item.is-current {
  background: var(--nw-primary-soft);
  color: var(--nw-primary-hover);
}

.favs__section {
  margin-right: 6px;
  color: var(--nw-text-3);
}

.favs__empty {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
