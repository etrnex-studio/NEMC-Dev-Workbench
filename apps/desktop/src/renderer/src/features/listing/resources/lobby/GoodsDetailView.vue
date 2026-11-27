<script setup lang="ts">
/** 联机大厅商品详情：基本信息、详情信息与图片集（docs/internal/platform/features/pe-resources.md 二 §4）。 */
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDescriptions, NDescriptionsItem } from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import PageHeader from '../../../../components/base/PageHeader.vue'
import { useLoader } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { lobbyApi } from '../resources-api'
import { useGoodsLabels } from './goods-labels'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const labels = useGoodsLabels()
const lobbyId = computed(() => String(route.params['lobbyId'] ?? ''))
const goodsId = computed(() => String(route.params['goodsId'] ?? ''))
const detail = useLoader(() => lobbyApi.goods(lobbyId.value, goodsId.value))
const groups = useLoader(() => lobbyApi.groups(lobbyId.value))

const SCENES: Readonly<Record<number, string>> = {
  1: 'resources.lobby.edit.scenes.s1',
  2: 'resources.lobby.edit.scenes.s2'
}

const fields = computed(() => {
  const d = detail.data.value
  if (!d) return []
  const scenes = d.purchaseScenes.map((s) => (SCENES[s] ? t(SCENES[s]) : String(s)))
  return [
    { key: 'id', label: t('resources.lobby.edit.id'), value: d.id },
    { key: 'name', label: t('resources.lobby.edit.name'), value: d.name },
    { key: 'brief', label: t('resources.lobby.edit.brief'), value: d.brief },
    {
      key: 'price',
      label: t('resources.lobby.edit.price'),
      value: `${labels.priceTypeTitle(d.priceType)} ${d.price}`
    },
    {
      key: 'limit',
      label: t('resources.lobby.edit.limit'),
      value:
        d.purchaseLimit === -1
          ? t('resources.lobby.goodsDetail.unlimited')
          : String(d.purchaseLimit)
    },
    { key: 'scene', label: t('resources.lobby.edit.scene'), value: scenes.join('、') },
    {
      key: 'group',
      label: t('resources.lobby.edit.group'),
      value: labels.groupName(groups.data.value ?? [], d.groupId)
    },
    {
      key: 'charge',
      label: t('resources.lobby.edit.chargeType'),
      value: labels.chargeType(d.chargeType)
    },
    { key: 'chargeDesc', label: t('resources.lobby.edit.chargeDesc'), value: d.chargeDesc },
    { key: 'command', label: t('resources.lobby.edit.command'), value: d.command }
  ]
})

const gallery = computed(() => {
  const d = detail.data.value
  if (!d) return []
  const titles = [
    t('resources.lobby.edit.cover'),
    ...[1, 2, 3].map((n) => t('resources.lobby.edit.slider', { n }))
  ]
  return [d.cover, ...d.sliders].flatMap((image, i) =>
    image ? [{ key: i, url: image.url, title: titles[i] ?? image.title }] : []
  )
})

onMounted(() => {
  void detail.load()
  void groups.load()
})
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t('resources.lobby.goodsDetail.title')"
      :crumbs="[t('nav.groups.works'), t('nav.listing'), t('resources.lobby.title')]"
    >
      <template #actions>
        <NButton @click="router.back()">
          <template #icon><ArrowLeft :size="16" /></template>
          {{ t('resources.common.back') }}
        </NButton>
      </template>
    </PageHeader>
    <template v-if="detail.data.value">
      <NCard :title="t('resources.lobby.edit.basic')" class="nw-rise" :style="{ '--i': 0 }">
        <NDescriptions :column="2" label-placement="left" bordered size="small">
          <NDescriptionsItem v-for="field in fields" :key="field.key" :label="field.label">
            {{ field.value }}
          </NDescriptionsItem>
        </NDescriptions>
      </NCard>
      <NCard :title="t('resources.lobby.edit.info')" class="nw-rise" :style="{ '--i': 1 }">
        <p class="info">{{ detail.data.value.info }}</p>
      </NCard>
      <NCard
        v-if="gallery.length"
        :title="t('resources.lobby.goodsDetail.gallery')"
        class="nw-rise"
        :style="{ '--i': 2 }"
      >
        <div class="gallery">
          <figure v-for="image in gallery" :key="image.key" class="gallery__item">
            <img :src="image.url" alt="" />
            <figcaption>{{ image.title }}</figcaption>
          </figure>
        </div>
      </NCard>
    </template>
  </PageLayout>
</template>

<style scoped>
.info {
  margin: 0;
  white-space: pre-line;
  color: var(--nw-text-2);
}

.gallery {
  display: flex;
  gap: var(--nw-sp-4);
  flex-wrap: wrap;
}

.gallery__item {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
}

.gallery__item img {
  max-height: 160px;
  border-radius: var(--nw-radius-md);
}

.gallery__item figcaption {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}
</style>
