<script setup lang="ts">
/** 新品热门：按期数查看，卡片每页 9 个、最多 20 个（docs/internal/platform/features/data-income.md §6.4）。 */
import { computed, onMounted, ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { NPagination, NSelect, NSpin, NTag } from 'naive-ui'
import { Star } from 'lucide-vue-next'
import type { RankCategory, RankNewBoard } from '../../../../../shared/dto/analytics'
import EmptyState from '../../../components/base/EmptyState.vue'
import { defaultPeriodEnd, downloadText, periodOptions } from '../composables/rank-format'
import type { RankCache } from '../composables/use-rank-cache'
import { rankApi } from '../rank-api'

const props = defineProps<{ category: RankCategory; cache: RankCache }>()
const { t } = useI18n()
const period = ref(defaultPeriodEnd())
const board = shallowRef<RankNewBoard | null>(null)
const options = shallowRef<{ label: string; value: string }[]>([])
const loading = ref(false)
const page = ref(1)

const items = computed(() => (board.value?.items ?? []).slice(0, 20))
const visible = computed(() => items.value.slice((page.value - 1) * 9, page.value * 9))

async function load(date: string): Promise<void> {
  period.value = date
  page.value = 1
  loading.value = true
  const key = `fresh-${props.category}-${date}`
  board.value = (await props.cache(key, () => rankApi.fresh(props.category, date))) ?? null
  loading.value = false
  // 期数选项由首行的期数信息生成；没有数据时保留原来的选项
  const next = periodOptions(board.value?.period ?? null)
  if (next.length) {
    options.value = next.map((o) => ({
      value: o.value,
      label: t('analytics.rank.period.label', { ...o })
    }))
  }
}

onMounted(() => void load(period.value))
</script>

<template>
  <div class="fresh">
    <NSelect
      :value="options.length ? period : null"
      :options="options"
      :placeholder="t('analytics.rank.period.placeholder')"
      class="fresh__period"
      @update:value="(v: string) => load(v)"
    />
    <NSpin :show="loading">
      <Transition name="nw-fade" mode="out-in">
        <div v-if="visible.length" :key="`${period}-${page}`" class="fresh__grid">
          <article
            v-for="(item, i) in visible"
            :key="item.name + i"
            class="card nw-rise nw-pressable"
            :style="{ '--i': i }"
          >
            <div class="card__icon">
              <img v-if="item.iconUrl" :src="item.iconUrl" alt="" />
              <span v-else>{{ t('analytics.rank.card.noImage') }}</span>
            </div>
            <div class="card__body">
              <div class="card__name">{{ item.name }}</div>
              <div class="card__sub">
                {{ t('analytics.rank.developer', { name: item.developer }) }}
              </div>
              <div class="card__sub">
                {{ t('analytics.rank.card.rating') }}<Star :size="12" class="card__star" />{{
                  item.rating === null ? t('analytics.rank.none') : item.rating.toFixed(1)
                }}
                <span class="card__gap"
                  >{{ t('analytics.rank.card.downloads') }}{{ downloadText(item.downloads) }}</span
                >
              </div>
              <div class="card__sub">
                {{ t('analytics.rank.card.playtime', { n: item.playtime }) }}
              </div>
              <div class="card__tags">
                <NTag
                  v-for="label in item.labels.slice(0, 3)"
                  :key="label"
                  size="tiny"
                  :bordered="false"
                  >{{ label }}</NTag
                >
              </div>
            </div>
          </article>
        </div>
        <EmptyState v-else-if="!loading" :title="t('analytics.rank.empty')" />
      </Transition>
    </NSpin>
    <NPagination
      v-if="items.length > 9"
      v-model:page="page"
      :page-size="9"
      :item-count="items.length"
      class="fresh__pager"
    />
  </div>
</template>

<style scoped>
.fresh {
  display: grid;
  gap: var(--nw-sp-4);
}

.fresh__period {
  width: 280px;
}

.fresh__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--nw-sp-4);
}

.card {
  display: flex;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
}

.card__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 72px;
  height: 72px;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-strong);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.card__icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.card__body {
  display: grid;
  align-content: start;
  gap: 2px;
  min-width: 0;
}

.card__name {
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card__sub {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.card__star {
  margin: 0 2px;
  vertical-align: -1px;
  color: var(--nw-warning);
}

.card__gap {
  margin-left: var(--nw-sp-3);
}

.card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
  margin-top: var(--nw-sp-1);
}

.fresh__pager {
  justify-content: flex-end;
}
</style>
