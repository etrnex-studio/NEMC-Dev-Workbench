<script setup lang="ts">
/** 激励活动卡片（活动卡片样式）：左侧头图、名称、已参与、起止日期与标签；右侧介绍与“前往参与”。整卡可点击。 */
import { useI18n } from 'vue-i18n'
import { NButton, NTag } from 'naive-ui'
import type { IncentiveActivityCard } from '../../../../../shared/dto/incentive'
import { formatDate } from '../../../lib/date-format'

defineProps<{ activity: IncentiveActivityCard }>()
const emit = defineEmits<{ open: [] }>()
const { t } = useI18n()
</script>

<template>
  <button type="button" class="card nw-pressable" @click="emit('open')">
    <div class="card__main">
      <div class="card__banner">
        <img v-if="activity.bannerUrl" :src="activity.bannerUrl" alt="" loading="lazy" />
      </div>
      <div class="card__head">
        <b class="card__name">{{ activity.name }}</b>
        <NTag v-if="activity.joined" size="small" :bordered="false" type="success">{{
          t('incentive.center.joined')
        }}</NTag>
      </div>
      <span class="card__meta">{{
        t('incentive.center.period', {
          from: formatDate(activity.beginAt),
          to: formatDate(activity.endAt)
        })
      }}</span>
      <div v-if="activity.tags.length" class="card__tags">
        <NTag v-for="tag in activity.tags" :key="tag" size="tiny" :bordered="false">{{
          t(`incentive.tags.${tag}`)
        }}</NTag>
      </div>
    </div>
    <div class="card__side">
      <p class="card__text">{{ activity.introduce }}</p>
      <NButton type="primary" size="small" tabindex="-1">{{ t('incentive.center.join') }}</NButton>
    </div>
  </button>
</template>

<style scoped>
.card {
  display: grid;
  grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
  gap: var(--nw-sp-4);
  width: 100%;
  padding: var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-raised);
  color: var(--nw-text);
  text-align: left;
  font: inherit;
  cursor: pointer;
}

.card:hover {
  border-color: var(--nw-border-strong);
}

.card__main {
  display: grid;
  gap: var(--nw-sp-2);
  align-content: start;
  min-width: 0;
}

.card__banner {
  aspect-ratio: 7 / 2;
  overflow: hidden;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-strong);
}

.card__banner img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  transition: transform var(--nw-dur-slow) var(--nw-ease-out);
}

.card:hover .card__banner img {
  transform: scale(1.02);
}

.card__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.card__name {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: var(--nw-fs-md);
}

.card__meta {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
}

.card__side {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  align-items: flex-end;
  gap: var(--nw-sp-3);
  min-width: 0;
}

.card__text {
  display: -webkit-box;
  align-self: stretch;
  margin: 0;
  overflow: hidden;
  -webkit-line-clamp: 6;
  -webkit-box-orient: vertical;
  white-space: pre-wrap;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
