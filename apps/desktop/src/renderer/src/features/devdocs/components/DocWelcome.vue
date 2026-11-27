<script setup lang="ts">
/** 没有打开文档时的引导：提示从左侧目录进入，列出本部分的收藏与使用提示。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { Star } from 'lucide-vue-next'
import type { DocFavorite } from '../../../../../shared/dto/devdocs'
import EmptyState from '../../../components/base/EmptyState.vue'

const props = defineProps<{
  sectionLabel: string
  pageCount: number
  favorites: readonly DocFavorite[]
}>()
const emit = defineEmits<{ open: [path: string] }>()
const { t } = useI18n()
const tips = computed(() => [
  t('devdocs.welcome.tipFilter'),
  t('devdocs.welcome.tipSearch'),
  t('devdocs.welcome.tipFavorite')
])
const shown = computed(() => props.favorites.slice(0, 8))
</script>

<template>
  <div class="welcome">
    <EmptyState
      :title="t('devdocs.welcome.title')"
      :description="t('devdocs.welcome.description', { section: sectionLabel, count: pageCount })"
      :items="tips"
    >
      <template v-if="shown.length" #action>
        <div class="welcome__favs">
          <span class="welcome__label">{{ t('devdocs.welcome.favorites') }}</span>
          <div class="welcome__list">
            <NButton
              v-for="item in shown"
              :key="item.path"
              size="small"
              secondary
              @click="emit('open', item.path)"
            >
              <template #icon><Star :size="14" /></template>
              {{ item.title }}
            </NButton>
          </div>
        </div>
      </template>
    </EmptyState>
  </div>
</template>

<style scoped>
.welcome {
  display: grid;
  place-items: center;
  min-height: 100%;
  padding: var(--nw-sp-6);
}

.welcome__favs {
  display: grid;
  justify-items: center;
  gap: var(--nw-sp-2);
  margin-top: var(--nw-sp-3);
}

.welcome__label {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.welcome__list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--nw-sp-2);
  max-width: 560px;
}
</style>
