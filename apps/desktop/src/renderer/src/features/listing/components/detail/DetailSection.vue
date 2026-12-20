<script setup lang="ts">
/** 详情页的一个分区：左侧标签、右侧值；多段值逐行显示。 */
import { useI18n } from 'vue-i18n'
import { NCard } from 'naive-ui'
import type { DetailRow } from '../../composables/detail-rows'

defineProps<{ title: string; rows: readonly DetailRow[]; labelWidth: number }>()
const { t } = useI18n()
</script>

<template>
  <NCard :title="title" size="small">
    <dl class="rows" :style="{ '--label-w': `${labelWidth}px` }">
      <template v-for="(row, i) in rows" :key="`${row.key}-${i}`">
        <dt>{{ t(`listing.detail.rows.${row.key}`) }}</dt>
        <dd :class="{ 'nw-selectable': !row.image }">
          <img v-if="row.image" :src="row.image" alt="" class="rows__image" />
          <template v-else-if="row.items">
            <span v-for="item in row.items" :key="item" class="rows__item">{{ item }}</span>
          </template>
          <template v-else>{{ row.value || '-' }}</template>
        </dd>
      </template>
    </dl>
  </NCard>
</template>

<style scoped>
.rows {
  display: grid;
  grid-template-columns: var(--label-w) minmax(0, 1fr);
  gap: var(--nw-sp-2) var(--nw-sp-4);
  margin: 0;
}

.rows dt {
  color: var(--nw-text-3);
  text-align: right;
}

.rows dd {
  display: grid;
  gap: 2px;
  margin: 0;
  min-width: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.rows__image {
  max-width: 100%;
  max-height: 400px;
  border-radius: var(--nw-radius-sm);
}
</style>
