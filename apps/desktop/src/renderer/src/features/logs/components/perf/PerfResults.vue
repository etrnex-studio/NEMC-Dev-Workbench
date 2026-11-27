<script setup lang="ts">
/** 一次采集的结果：热点、调用树、火焰图与线程；调用树与火焰图按线程查看，默认取耗时最多的线程。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSelect, NTab, NTabs } from 'naive-ui'
import type { PerfDataset } from '../../../../../../shared/dto/logs'
import { formatNs } from '../../perf/perf-format'
import PerfCallTree from './PerfCallTree.vue'
import PerfFlame from './PerfFlame.vue'
import PerfHotspots from './PerfHotspots.vue'
import PerfThreads from './PerfThreads.vue'

const props = defineProps<{ dataset: PerfDataset }>()
const { t } = useI18n()
const VIEWS = ['hotspots', 'calltree', 'flame', 'threads'] as const
const view = ref<(typeof VIEWS)[number]>('hotspots')
const threadId = ref<string | null>(null)

const threads = computed(() => [...props.dataset.threads].sort((a, b) => b.total - a.total))
const threadOptions = computed(() =>
  threads.value.map((x) => ({ label: `${x.name} · ${formatNs(x.total)}`, value: x.id }))
)
const roots = computed(() => threads.value.find((x) => x.id === threadId.value)?.roots ?? [])
const byThread = computed(() => view.value === 'calltree' || view.value === 'flame')

watch(
  threads,
  (list) => {
    if (!list.some((x) => x.id === threadId.value)) threadId.value = list[0]?.id ?? null
  },
  { immediate: true }
)

function pickThread(id: string): void {
  threadId.value = id
  view.value = 'calltree'
}
</script>

<template>
  <section class="results">
    <div class="results__bar">
      <NTabs v-model:value="view" type="line" size="small" class="results__tabs">
        <NTab v-for="v in VIEWS" :key="v" :name="v">{{ t(`logs.perf.views.${v}`) }}</NTab>
      </NTabs>
      <NSelect
        v-if="byThread"
        v-model:value="threadId"
        size="small"
        class="results__thread"
        :options="threadOptions"
        :placeholder="t('logs.perf.thread')"
      />
    </div>
    <div class="results__body">
      <PerfHotspots v-if="view === 'hotspots'" :zones="dataset.zones" />
      <PerfCallTree v-else-if="view === 'calltree'" :roots="roots" />
      <PerfFlame v-else-if="view === 'flame'" :roots="roots" />
      <PerfThreads v-else :threads="threads" @pick="pickThread" />
    </div>
  </section>
</template>

<style scoped>
.results {
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  gap: var(--nw-sp-2);
  min-height: 0;
}

.results__bar {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.results__tabs {
  flex: 1;
  min-width: 0;
}

.results__thread {
  width: 260px;
}

.results__body {
  min-height: 0;
}
</style>
