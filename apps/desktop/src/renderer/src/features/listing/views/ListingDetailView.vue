<script setup lang="ts">
/** 组件详情：基本信息、上传PE资源管理、试玩模组资源与图文（docs/internal/platform/features/components.md §4.6）。 */
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { ArrowLeft, Pencil } from 'lucide-vue-next'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import EmptyState from '../../../components/base/EmptyState.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import { useLoader } from '../../../composables/use-request'
import PageLayout from '../../../layouts/PageLayout.vue'
import ListingTabs from '../tabs/ListingTabs.vue'
import { useListingTabs } from '../tabs/use-listing-tabs'
import DetailMedia from '../components/detail/DetailMedia.vue'
import DetailSection from '../components/detail/DetailSection.vue'
import { basicRows, demoRows, resourceRows } from '../composables/detail-rows'
import { typeLabel } from '../../../domains/listing/listing-format'
import { listingApi } from '../../../domains/listing/listing-api'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const tabs = useListingTabs()
const id = computed(() => String(route.params['id'] ?? ''))
const detail = useLoader(() => listingApi.detail(id.value))
const tr = (key: string, values?: Record<string, unknown>) => (values ? t(key, values) : t(key))

const sections = computed(() => {
  const d = detail.data.value
  if (!d) return null
  const demoType = d.demo ? typeLabel(d.demo.type, { [d.type]: d.names.type }, tr) : ''
  return { basic: basicRows(tr, d), resource: resourceRows(tr, d), demo: demoRows(tr, d, demoType) }
})

function back(): void {
  if (window.history.length > 1) router.back()
  else void router.push({ name: 'listing' })
}

watch(id, (value) => value && void detail.load(), { immediate: true })
</script>

<template>
  <PageLayout>
    <div class="detail">
      <PageHeader
        :title="detail.data.value?.name ?? t('nav.listing')"
        :crumbs="[t('nav.groups.works'), t('nav.listing')]"
      >
        <template #meta>
          <span class="nw-selectable">{{ id }}</span>
        </template>
        <template #actions>
          <NButton @click="back">
            <template #icon><ArrowLeft :size="14" /></template>{{ t('listing.detail.back') }}
          </NButton>
          <NButton
            type="primary"
            :disabled="!detail.data.value"
            @click="router.replace({ name: 'listingEdit', params: { id } })"
          >
            <template #icon><Pencil :size="14" /></template>{{ t('listing.detail.edit') }}
          </NButton>
        </template>
      </PageHeader>
      <ListingTabs :combos="tabs.combos" :persona="tabs.persona" />
      <AsyncReveal :ready="!(detail.loading.value && !detail.data.value)">
        <Transition name="nw-page" mode="out-in">
          <div v-if="sections && detail.data.value" :key="id" class="detail__body">
            <DetailSection
              :title="t('listing.detail.basic')"
              :rows="sections.basic"
              :label-width="180"
            />
            <DetailSection
              :title="t('listing.detail.resource')"
              :rows="sections.resource"
              :label-width="130"
            />
            <DetailSection
              v-if="sections.demo.length"
              :title="t('listing.detail.demo')"
              :rows="sections.demo"
              :label-width="130"
            />
            <DetailMedia v-if="!detail.data.value.mainCity" :detail="detail.data.value" />
          </div>
          <EmptyState v-else-if="!detail.loading.value" :title="t('listing.detail.notFound')" />
        </Transition>
      </AsyncReveal>
    </div>
  </PageLayout>
</template>

<style scoped>
.detail {
  display: grid;
  gap: var(--nw-sp-4);
}

.detail__body {
  display: grid;
  gap: var(--nw-sp-3);
}
</style>
