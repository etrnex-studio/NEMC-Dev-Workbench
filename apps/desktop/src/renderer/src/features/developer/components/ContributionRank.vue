<script setup lang="ts">
/** 模组能力贡献榜：前 10 名，没有分页；前三名特殊样式，本人行高亮（按 nickname 比对）。 */
import { computed, h, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAvatar, NCard, NDataTable, NTag, type DataTableColumns } from 'naive-ui'
import type { RankRowView } from '../../../../../shared/dto/developer'
import { useLoader } from '../../../composables/use-request'
import { developerApi } from '../developer-api'
import { tableScrollX } from '../../../components/base/table-width'

const props = defineProps<{ month: string; nickname: string }>()
const { t } = useI18n()
const rows = useLoader(() => developerApi.rank())

const isSelf = (row: RankRowView) => props.nickname !== '' && row.nickname === props.nickname

function developerCell(row: RankRowView) {
  return h('div', { class: 'rank-dev' }, [
    // NAvatar 有默认插槽时优先显示文字，有头像时不传插槽
    row.avatarUrl
      ? h(NAvatar, { size: 32, round: true, src: row.avatarUrl, objectFit: 'cover' })
      : h(NAvatar, { size: 32, round: true }, () => row.nickname.slice(0, 1)),
    h('span', row.nickname),
    isSelf(row)
      ? h(NTag, { size: 'small', bordered: false, type: 'success' }, () =>
          t('developer.contribution.self')
        )
      : null
  ])
}

const columns = computed<DataTableColumns<RankRowView>>(() => [
  {
    title: t('developer.contribution.columns.rank'),
    key: 'rank',
    width: 160,
    render: (r) => h('span', { class: ['rank-no', r.rank < 4 ? `is-top-${r.rank}` : ''] }, r.rank)
  },
  { title: t('developer.contribution.columns.developer'), key: 'nickname', render: developerCell },
  {
    title: t('developer.contribution.columns.score'),
    key: 'score',
    width: 180,
    render: (r) => h('span', { class: ['rank-score', r.rank < 4 ? 'is-top' : ''] }, r.score)
  }
])

onMounted(() => void rows.load())
</script>

<template>
  <NCard size="small" class="rank nw-rise" :style="{ '--i': 1 }">
    <template #header>
      <span class="rank__title">
        <span v-if="month" class="rank__month">{{ month }}</span>
        {{ t('developer.contribution.board10') }}
      </span>
    </template>
    <template #header-extra>
      <span class="rank__hint">{{ t('developer.contribution.top10') }}</span>
    </template>
    <NDataTable
      :columns="columns"
      :scroll-x="tableScrollX(columns)"
      :data="[...(rows.data.value ?? [])]"
      :loading="rows.loading.value"
      :row-key="(r: RankRowView) => r.rank"
      :row-class-name="(r: RankRowView) => (isSelf(r) ? 'is-self' : '')"
      size="small"
    >
      <template #empty>
        <span class="rank__hint">{{ t('developer.contribution.empty') }}</span>
      </template>
    </NDataTable>
  </NCard>
</template>

<style scoped>
.rank__title {
  display: flex;
  align-items: baseline;
  gap: var(--nw-sp-2);
}

.rank__month {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.rank__hint {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.rank :deep(.rank-dev) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.rank :deep(.rank-no) {
  display: inline-grid;
  place-items: center;
  min-width: 28px;
  height: 28px;
  border-radius: 50%;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-2);
}

.rank :deep(.rank-no.is-top-1) {
  background: var(--nw-warning-soft);
  color: var(--nw-warning);
}

.rank :deep(.rank-no.is-top-2) {
  background: var(--nw-info-soft);
  color: var(--nw-info);
}

.rank :deep(.rank-no.is-top-3) {
  background: var(--nw-purple-soft);
  color: var(--nw-purple);
}

.rank :deep(.rank-score) {
  font-variant-numeric: tabular-nums;
}

.rank :deep(.rank-score.is-top) {
  font-weight: 600;
  color: var(--nw-text);
}

.rank :deep(.is-self td) {
  background: var(--nw-primary-soft);
}
</style>
