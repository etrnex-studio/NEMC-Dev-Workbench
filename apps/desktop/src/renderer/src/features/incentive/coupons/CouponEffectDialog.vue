<script setup lang="ts">
/** 作品推广券效果：推广信息与各项倍数；倍数大于 1 为绿色，小于 1 为红色。 */
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NSpin } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useLoader } from '../../../composables/use-request'
import { formatDate } from '../../../lib/date-format'
import { incentiveApi } from '../incentive-api'
import { PERIOD_TAIL } from './coupon-rules'

const props = defineProps<{ id: string | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const effect = useLoader(() => incentiveApi.effect(props.id ?? ''))
const e = computed(() => effect.data.value)

const tone = (n: number | null): string => {
  if (n === null) return ''
  if (n > 1) return 'is-up'
  return n < 1 ? 'is-down' : ''
}

const QUALITY_TONE = { better: 'is-up', worse: 'is-down', neutral: '' } as const

/** 曝光与收益两行；收益倍数为 0 或缺失时网页端不显示该行。 */
const exposure = computed(() => {
  const v = e.value
  if (!v) return []
  return [
    { key: 'shownUp', n: v.shownUpRate },
    ...(v.diamondAmountUpRate ? [{ key: 'diamondAmountUp', n: v.diamondAmountUpRate }] : [])
  ]
})

const quality = computed(() => {
  const v = e.value
  if (!v) return []
  return [
    { key: 'clickUp', n: v.clickUpRate },
    { key: 'buyUp', n: v.buyUpRate },
    { key: 'diamondUp', n: v.diamondUpRate }
  ]
})

const typeName = (type: string): string =>
  type === 'month' ? t('incentive.coupons.types.month') : type

watch(
  () => props.id,
  (id) => {
    effect.data.value = null
    if (id) void effect.load()
  }
)
</script>

<template>
  <AppDialog
    :show="id !== null"
    :title="t('incentive.effect.title')"
    size="md"
    @close="emit('close')"
  >
    <NSpin :show="effect.loading.value">
      <div v-if="e" class="effect">
        <dl class="effect__info">
          <dt>{{ t('incentive.effect.id') }}</dt>
          <dd>{{ e.id }}</dd>
          <dt>{{ t('incentive.effect.period') }}</dt>
          <dd>
            {{
              e.startAt === null
                ? '-'
                : t('incentive.detail.range', {
                    from: formatDate(e.startAt),
                    to: formatDate(e.startAt + PERIOD_TAIL)
                  })
            }}
          </dd>
          <dt>{{ t('incentive.effect.item') }}</dt>
          <dd>{{ e.itemName }}</dd>
          <dt>{{ t('incentive.effect.coupons') }}</dt>
          <dd>{{ typeName(e.type) }}</dd>
        </dl>
        <section class="effect__block">
          <b>{{ t('incentive.effect.exposureTitle') }}</b>
          <p>{{ t('incentive.effect.exposureLead') }}</p>
          <ul>
            <li v-for="row in exposure" :key="row.key" :class="tone(row.n)">
              {{ t(`incentive.effect.${row.key}`, { n: row.n ?? '-' }) }}
            </li>
          </ul>
        </section>
        <section class="effect__block">
          <b>{{ t('incentive.effect.qualityTitle') }}</b>
          <ul>
            <li v-if="e.exposureQuality" :class="QUALITY_TONE[e.exposureLevel]">
              {{ t('incentive.effect.quality', { q: e.exposureQuality }) }}
            </li>
            <li v-for="row in quality" :key="row.key" :class="tone(row.n)">
              {{ t(`incentive.effect.${row.key}`, { n: row.n ?? '-' }) }}
            </li>
          </ul>
        </section>
        <p v-if="e.usedDesc" class="effect__desc">{{ e.usedDesc }}</p>
      </div>
    </NSpin>
    <template #action>
      <div class="effect__actions">
        <NButton @click="emit('close')">{{ t('incentive.effect.close') }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.effect {
  display: grid;
  gap: var(--nw-sp-4);
}

.effect__info {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--nw-sp-2) var(--nw-sp-4);
  margin: 0;
}

.effect__info dt {
  color: var(--nw-text-3);
}

.effect__info dd {
  margin: 0;
}

.effect__block p {
  margin: var(--nw-sp-1) 0 0;
  color: var(--nw-text-2);
}

.effect__block ul {
  display: grid;
  gap: var(--nw-sp-1);
  margin: var(--nw-sp-2) 0 0;
  padding-left: var(--nw-sp-5);
  color: var(--nw-text-2);
}

.effect__block li.is-up {
  color: var(--nw-success);
}

.effect__block li.is-down {
  color: var(--nw-error);
}

.effect__desc {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.effect__actions {
  display: flex;
  justify-content: flex-end;
}
</style>
