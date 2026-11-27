<script setup lang="ts">
/** 整合包详情（只读）：基本信息、组合包资源、详情、更新纪要、图片集与视频。 */
import { computed, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { NButton, NCard, NDescriptions, NDescriptionsItem } from 'naive-ui'
import { ArrowLeft, Film, Pencil } from 'lucide-vue-next'
import AsyncReveal from '../../../../components/base/AsyncReveal.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import RichView from '../../../../components/domain/rich/RichView.vue'
import { useLoader } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { comboApi, resourcesApi } from '../resources-api'
import ComboDiscountField from './edit/ComboDiscountField.vue'
import { formFromDetail, totalPrice } from './edit/combo-form'
import ComboResourceTable from './edit/ComboResourceTable.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const id = computed(() => String(route.params['id'] ?? ''))
const context = useLoader(() => resourcesApi.context())
const detail = useLoader(() => comboApi.detail(id.value))

const d = computed(() => detail.data.value)
const items = computed(() => (d.value ? formFromDetail(d.value).items : []))
const total = computed(() => totalPrice(items.value))
const base = computed(() =>
  d.value?.defaultDiscount
    ? [{ percent: d.value.defaultDiscount.percent, beginAt: 0, endAt: 0 }]
    : []
)
const limited = computed(() =>
  (d.value?.timeLimitDiscounts ?? []).map((x) => ({
    percent: x.percent,
    beginAt: x.beginAt ?? 0,
    endAt: x.endAt ?? 0
  }))
)
const slotTitle = (channelId: number) =>
  context.data.value?.consts.peChannels.find((s) => s.id === channelId)?.title ?? ''

watch(id, () => void detail.load(), { immediate: true })
onMounted(() => void context.load())
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t('resources.combo.detail.title')"
      :crumbs="[t('nav.groups.works'), t('nav.listing'), t('resources.combo.title')]"
    >
      <template #actions>
        <NButton @click="router.back()"
          ><ArrowLeft :size="14" />{{ t('resources.common.back') }}</NButton
        >
        <NButton
          type="primary"
          @click="router.replace({ name: 'listingComboEdit', params: { id } })"
          ><Pencil :size="14" />{{ t('resources.common.edit') }}</NButton
        >
      </template>
    </PageHeader>
    <AsyncReveal :ready="!(detail.loading.value && !d)">
      <div v-if="d" class="detail">
        <NCard :title="t('resources.combo.basic.title')" size="small" class="nw-rise">
          <NDescriptions label-placement="left" :column="1" size="small">
            <NDescriptionsItem :label="t('resources.combo.basic.id')">{{ d.id }}</NDescriptionsItem>
            <NDescriptionsItem
              v-if="d.packType !== null"
              :label="t('resources.combo.basic.packType')"
              >{{ t(`resources.combo.packTypes.p${d.packType}`) }}</NDescriptionsItem
            >
            <NDescriptionsItem :label="t('resources.combo.basic.name')">{{
              d.name
            }}</NDescriptionsItem>
            <NDescriptionsItem v-if="base.length" :label="t('resources.combo.basic.baseDiscount')">
              <ComboDiscountField
                :discounts="base"
                :limited="false"
                :total="total"
                :min-price="0"
                readonly
              />
            </NDescriptionsItem>
            <NDescriptionsItem
              v-if="limited.length"
              :label="t('resources.combo.basic.timeDiscount')"
            >
              <ComboDiscountField
                :discounts="limited"
                :limited="true"
                :total="total"
                :min-price="0"
                readonly
              />
            </NDescriptionsItem>
          </NDescriptions>
        </NCard>
        <ComboResourceTable
          :items="items"
          :pe-types="context.data.value?.consts.peTypes ?? []"
          :title="t('resources.combo.detail.resources')"
          readonly
        />
        <NCard :title="t('resources.combo.info.title')" size="small">
          <RichView :html="d.infoHtml" tone="app" />
        </NCard>
        <NCard :title="t('resources.combo.summary.title')" size="small">
          <p v-if="d.updateSummary" class="text">{{ d.updateSummary }}</p>
          <p v-else class="muted">{{ t('resources.combo.summary.empty') }}</p>
        </NCard>
        <NCard :title="t('resources.combo.detail.gallery', { name: d.name })" size="small">
          <div class="gallery">
            <figure
              v-for="(image, i) in d.images"
              :key="image.channelId"
              class="nw-rise"
              :style="{ '--i': i }"
            >
              <img v-if="image.url" :src="image.url" alt="" />
              <figcaption>{{ slotTitle(image.channelId) }}</figcaption>
            </figure>
          </div>
        </NCard>
        <NCard
          v-if="d.video"
          :title="t('resources.combo.detail.video', { name: d.name })"
          size="small"
        >
          <div class="video">
            <img v-if="d.video.coverUrl" :src="d.video.coverUrl" alt="" />
            <span class="muted"><Film :size="14" />{{ d.video.url }}</span>
          </div>
        </NCard>
      </div>
    </AsyncReveal>
  </PageLayout>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--nw-sp-4);
}

.text {
  margin: 0;
  white-space: pre-line;
}

.muted {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-1);
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
  word-break: break-all;
}

.gallery {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-4);
}

.gallery figure {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
}

.gallery img,
.video img {
  max-height: 160px;
  max-width: 320px;
  border-radius: var(--nw-radius-md);
  object-fit: contain;
  background: var(--nw-bg-strong);
}

.gallery figcaption {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.video {
  display: grid;
  gap: var(--nw-sp-2);
  justify-items: start;
}
</style>
