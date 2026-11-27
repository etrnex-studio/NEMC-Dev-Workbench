<script setup lang="ts">
/** 我的申请中的“查看详情”：申请时填写的内容、素材与审核结果。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDescriptions, NDescriptionsItem } from 'naive-ui'
import type {
  PromotionApplicationView,
  PromotionMode,
  PromotionPlatform
} from '../../../../../shared/dto/marketing'
import { formatDate } from '../../../lib/date-format'
import { promotionApi } from './promotion-api'
import AppDialog from '../../../components/base/AppDialog.vue'
import RichView from '../../../components/domain/rich/RichView.vue'

const props = defineProps<{
  row: PromotionApplicationView | null
  platform: PromotionPlatform
  mode: PromotionMode
  tutorialUrl: string
}>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()

const title = computed(() =>
  t('marketing.promotion.detail.title', {
    platform: t(`marketing.promotion.platforms.${props.platform}`),
    mode: t(
      props.mode === 'apply'
        ? 'marketing.promotion.actions.apply'
        : 'marketing.promotion.actions.bid'
    )
  })
)
// 发烧平台填写的是推送标题与推送内容
const push = computed(() => props.row?.positionId === '14')
const images = computed(() =>
  [props.row?.imageUrl, props.row?.peImageUrl].filter((u): u is string => Boolean(u))
)
</script>

<template>
  <AppDialog :show="row !== null" :title="title" size="md" @close="emit('close')">
    <NDescriptions
      v-if="row"
      :column="1"
      label-placement="left"
      label-align="right"
      size="small"
      class="desc"
    >
      <NDescriptionsItem :label="t('marketing.promotion.form.period')">
        <div class="period">
          <span>{{ `${formatDate(row.startAt)} - ${formatDate(row.endAt)}` }}</span>
          <NButton v-if="tutorialUrl" size="tiny" @click="promotionApi.openExternal(tutorialUrl)">{{
            t('marketing.common.rules')
          }}</NButton>
        </div>
      </NDescriptionsItem>
      <NDescriptionsItem :label="t('marketing.promotion.form.item')">{{
        row.itemName
      }}</NDescriptionsItem>
      <template v-if="!push">
        <NDescriptionsItem :label="t('marketing.promotion.form.activity')"
          ><RichView :html="row.activityHtml" tone="app"
        /></NDescriptionsItem>
        <NDescriptionsItem :label="t('marketing.promotion.form.feature')"
          ><RichView :html="row.featureHtml" tone="app"
        /></NDescriptionsItem>
        <NDescriptionsItem :label="t('marketing.promotion.form.update')"
          ><RichView :html="row.updateHtml" tone="app"
        /></NDescriptionsItem>
      </template>
      <template v-else>
        <NDescriptionsItem :label="t('marketing.promotion.form.pushTitle')">{{
          row.pushTitle
        }}</NDescriptionsItem>
        <NDescriptionsItem :label="t('marketing.promotion.form.pushContent')"
          ><p class="text">{{ row.pushContent }}</p></NDescriptionsItem
        >
      </template>
      <NDescriptionsItem :label="t('marketing.promotion.detail.material')">
        <div class="images">
          <img v-for="url in images" :key="url" :src="url" alt="" />
        </div>
      </NDescriptionsItem>
      <NDescriptionsItem :label="t('marketing.promotion.detail.result')">{{
        t(`marketing.promotion.status.${row.display}`)
      }}</NDescriptionsItem>
      <NDescriptionsItem :label="t('marketing.promotion.detail.reason')"
        ><p class="text">{{ row.explanation }}</p></NDescriptionsItem
      >
    </NDescriptions>
  </AppDialog>
</template>

<style scoped>
.desc :deep(.n-descriptions-table-header) {
  width: 180px;
  color: var(--nw-text-3);
}

.period {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.text {
  margin: 0;
  white-space: pre-wrap;
}

.images {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.images img {
  height: 80px;
  width: auto;
  border-radius: var(--nw-radius-sm);
}
</style>
