<script setup lang="ts">
/** 手游榜：免费榜与畅销榜两栏并排，各取前 50（docs/internal/platform/features/data-income.md §6.1）。 */
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard, NSpin } from 'naive-ui'
import type { RankBoard, RankCategory, RankChartRow } from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import type { RankCache } from '../composables/use-rank-cache'
import { rankApi } from '../rank-api'
import RankChange from './RankChange.vue'

const props = defineProps<{ category: RankCategory; cache: RankCache }>()
const { t } = useI18n()
const BOARDS: readonly RankBoard[] = ['free', 'paid']
const rows = ref<Record<RankBoard, RankChartRow[]>>({ free: [], paid: [] })
const loading = ref(true)

/** rank_change 为正表示下降，为负表示上升；为 0 时只显示图标。 */
const trendOf = (change: number) => (change > 0 ? 'down' : change < 0 ? 'up' : 'same')

onMounted(async () => {
  const [free, paid] = await Promise.all(
    BOARDS.map((b) =>
      props.cache(`chart-${b}-${props.category}`, () => rankApi.chart(b, props.category))
    )
  )
  rows.value = { free: free ?? [], paid: paid ?? [] }
  loading.value = false
})
</script>

<template>
  <NSpin :show="loading">
    <div class="boards">
      <NCard v-for="b in BOARDS" :key="b" :title="t(`analytics.rank.boards.${b}`)" size="small">
        <div class="list">
          <div class="list__head">
            <span>{{ t('analytics.rank.columns.rank') }}</span>
            <span>{{ t('analytics.rank.columns.name') }}</span>
          </div>
          <div
            v-for="(r, i) in rows[b]"
            :key="r.rank"
            class="list__row nw-rise"
            :class="{ 'is-top': r.rank <= 3, 'is-tenth': i === 9 }"
            :style="{ '--i': i }"
          >
            <span class="list__rank">
              <b>{{ r.rank }}</b>
              <RankChange
                :trend="trendOf(r.change)"
                :n="r.change === 0 ? null : Math.abs(r.change)"
              />
            </span>
            <span class="list__name">{{ r.name }}</span>
          </div>
          <EmptyState v-if="!loading && rows[b].length === 0" :title="t('analytics.rank.empty')" />
        </div>
      </NCard>
    </div>
  </NSpin>
</template>

<style scoped>
.boards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--nw-sp-4);
  min-height: 200px;
}

.list {
  display: grid;
}

.list__head,
.list__row {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr);
  align-items: center;
  gap: var(--nw-sp-3);
  padding: 6px var(--nw-sp-2);
}

.list__head {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.list__row {
  border-radius: var(--nw-radius-sm);
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.list__row:hover {
  background: var(--nw-bg-strong);
}

.list__row.is-tenth {
  border-bottom: 1px dashed var(--nw-border-strong);
  border-radius: 0;
}

.list__rank {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.list__rank b {
  min-width: 24px;
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}

.list__row.is-top .list__rank b {
  color: var(--nw-warning);
}

.list__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
