<script setup lang="ts">
/** 商品管理外框：返回、橱窗编辑与库存编辑两个标签；分类在这里加载，两个标签共用。 */
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NTab, NTabs } from 'naive-ui'
import { ArrowLeft } from 'lucide-vue-next'
import type { GoodsGroup } from '../../../../../../shared/dto/resources'
import PageHeader from '../../../../components/base/PageHeader.vue'
import { useLoader } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { lobbyApi } from '../resources-api'
import ShowWindowPanel from './ShowWindowPanel.vue'
import StockPanel from './StockPanel.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const lobbyId = computed(() => String(route.params['lobbyId'] ?? ''))
const tab = computed<'show' | 'stock'>({
  get: () => (route.query['tab'] === 'stock' ? 'stock' : 'show'),
  set: (value) => void router.replace({ query: { tab: value } })
})
const groups = useLoader(() => lobbyApi.groups(lobbyId.value))

function onGroupsSaved(saved: GoodsGroup[]): void {
  groups.data.value = saved
}

onMounted(() => void groups.load())
</script>

<template>
  <PageLayout>
    <PageHeader
      :title="t('resources.lobby.title')"
      :crumbs="[t('nav.groups.works'), t('nav.listing'), t('resources.lobby.title')]"
    >
      <template #meta>
        <span>{{ lobbyId }}</span>
      </template>
      <template #actions>
        <NButton @click="router.push({ name: 'listingLobby' })">
          <template #icon><ArrowLeft :size="16" /></template>
          {{ t('resources.common.back') }}
        </NButton>
      </template>
    </PageHeader>
    <NTabs v-model:value="tab" type="line" size="small">
      <NTab name="show" :tab="t('resources.lobby.tabs.show')" />
      <NTab name="stock" :tab="t('resources.lobby.tabs.stock')" />
    </NTabs>
    <Transition name="nw-page" mode="out-in">
      <ShowWindowPanel
        v-if="tab === 'show'"
        key="show"
        :lobby-id="lobbyId"
        :groups="groups.data.value ?? []"
        @groups-saved="onGroupsSaved"
      />
      <StockPanel v-else key="stock" :lobby-id="lobbyId" />
    </Transition>
  </PageLayout>
</template>
