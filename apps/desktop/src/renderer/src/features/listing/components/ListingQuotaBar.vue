<script setup lang="ts">
/** 上架管理提审额度条：紧凑展示服务端返回的各类型已用/上限额度，不显示平台公告文案。 */
import { useI18n } from 'vue-i18n'
import { Gauge } from 'lucide-vue-next'
import type { SubmissionQuotaItem } from '../../../../../shared/dto/listing'
import { quotaPoolKey, quotaRatio, quotaTone } from './listing-quota'

defineProps<{ items: readonly SubmissionQuotaItem[] }>()

const { t } = useI18n()

function poolLabel(pool: string): string {
  const key = quotaPoolKey(pool)
  return key ? t(key) : pool
}
</script>

<template>
  <div v-if="items.length" class="quota" role="region" :aria-label="t('listing.quota.label')">
    <span class="quota__title">
      <Gauge :size="14" class="quota__icon" aria-hidden="true" />
      <span>{{ t('listing.quota.label') }}</span>
    </span>
    <div class="quota__list" role="list">
      <div
        v-for="(item, index) in items"
        :key="`${item.platform}-${item.pool}-${index}`"
        class="quota__pill"
        :class="`is-${quotaTone(item)}`"
        role="listitem"
      >
        <span class="quota__dot" aria-hidden="true" />
        <span class="quota__pool" :title="poolLabel(item.pool)">{{ poolLabel(item.pool) }}</span>
        <span v-if="item.limit <= 0" class="quota__value quota__value--unlimited">
          {{ t('listing.quota.unlimited') }}
        </span>
        <template v-else>
          <span
            class="quota__value"
            :title="`${t('listing.quota.usedPrefix')} ${item.used} / ${t('listing.quota.limitPrefix')} ${item.limit}`"
          >
            <strong class="quota__used">{{ item.used }}</strong>
            <span class="quota__sep">{{ '/' }}</span>
            <span>{{ item.limit }}</span>
          </span>
          <span class="quota__bar" aria-hidden="true">
            <span class="quota__fill" :style="{ transform: `scaleX(${quotaRatio(item)})` }" />
          </span>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.quota {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2) var(--nw-sp-3);
  min-width: 0;
}

.quota__title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex: none;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.quota__icon {
  flex: none;
  color: var(--nw-text-3);
}

.quota__list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.quota__pill {
  --quota-accent: var(--nw-primary);
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
  max-width: 100%;
  min-width: 0;
  padding: 4px 10px;
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
  font-size: var(--nw-fs-xs);
  line-height: 1.4;
}

.quota__pill.is-unlimited {
  --quota-accent: var(--nw-text-3);
}

.quota__pill.is-warn {
  --quota-accent: var(--nw-warning);
  border-color: color-mix(in srgb, var(--nw-warning) 42%, var(--nw-border));
  background: color-mix(in srgb, var(--nw-warning-soft) 55%, var(--nw-bg-panel));
}

.quota__pill.is-full {
  --quota-accent: var(--nw-error);
  border-color: color-mix(in srgb, var(--nw-error) 45%, var(--nw-border));
  background: color-mix(in srgb, var(--nw-error-soft) 60%, var(--nw-bg-panel));
}

.quota__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--quota-accent);
  flex: none;
}

.quota__pool {
  min-width: 0;
  overflow: hidden;
  color: var(--nw-text-2);
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.quota__value {
  display: inline-flex;
  align-items: baseline;
  gap: 3px;
  flex: none;
  color: var(--nw-text-2);
  font-family: var(--nw-mono);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.quota__value--unlimited {
  color: var(--nw-text-3);
  font-family: inherit;
}

.quota__used {
  color: var(--nw-text);
  font-weight: 600;
}

.quota__pill.is-warn .quota__used,
.quota__pill.is-full .quota__used {
  color: var(--quota-accent);
}

.quota__sep {
  color: var(--nw-text-3);
  margin: 0 1px;
}

.quota__bar {
  width: 40px;
  height: 4px;
  border-radius: 999px;
  background: var(--nw-bg-strong);
  overflow: hidden;
  flex: none;
}

.quota__fill {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--quota-accent);
  transform-origin: left center;
  transition: transform var(--nw-dur) var(--nw-ease);
}
</style>
