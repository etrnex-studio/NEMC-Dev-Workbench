<script setup lang="ts">
/** 手机版个性化皮肤列表：搜索、按状态显示的操作与定时上架（pe-resources.md 三 §4）。 */
import { computed, h, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDataTable, NInput, NSelect, type DataTableColumns } from 'naive-ui'
import { Plus } from 'lucide-vue-next'
import type { PersonaRow } from '../../../../../../shared/dto/resources'
import EmptyState from '../../../../components/base/EmptyState.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import { useLoader } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import ListingTabs from '../../tabs/ListingTabs.vue'
import ScheduleOnlineDialog from '../../../../domains/listing/dialogs/ScheduleOnlineDialog.vue'
import { useListingTabs } from '../../tabs/use-listing-tabs'
import StatusTag from '../StatusTag.vue'
import { formatDateTimeMin } from '../../../../lib/date-format'
import { useSessionStore } from '../../../../stores/session.store'
import { resourcesApi } from '../resources-api'
import { usePersonaActions } from './use-persona-actions'
import { usePersonaList } from './use-persona-list'
import { tableScrollX } from '../../../../components/base/table-width'

const { t } = useI18n()
const router = useRouter()
const tabs = useListingTabs()
const context = useLoader(() => resourcesApi.context())
const list = usePersonaList()
const { rows, form } = list
const actions = usePersonaActions(() => void rows.load())
const flow = actions.flow
const official = computed(() => context.data.value?.user.official ?? true)

const columns = computed<DataTableColumns<PersonaRow>>(() => [
  { title: t('resources.persona.columns.id'), key: 'id', minWidth: 130, sorter: true },
  { title: t('resources.persona.columns.name'), key: 'name', minWidth: 160, sorter: true },
  {
    title: t('resources.persona.columns.recommended'),
    key: 'recommended',
    width: 100,
    sorter: true,
    render: (r) => t(r.recommended ? 'resources.common.yes' : 'resources.common.no')
  },
  {
    title: t('resources.persona.columns.createdAt'),
    key: 'createdAt',
    width: 150,
    sorter: true,
    render: (r) => formatDateTimeMin(r.createdAt)
  },
  {
    title: t('resources.persona.columns.status'),
    key: 'status',
    width: 100,
    sorter: true,
    render: (r) => h(StatusTag, { status: r.status, set: 'persona' })
  },
  { title: t('resources.common.actions'), key: 'actions', width: 450, render: actions.render }
])

// 切换账号时清掉上一个账号的列表再读取
const session = useSessionStore()
const accountKey = computed(() => session.view?.activeId ?? null)
watch(
  accountKey,
  (key) => {
    context.reset()
    rows.reset()
    if (!key) return
    void context.load()
    void rows.load()
  },
  { immediate: true }
)
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.listing')" :crumbs="[t('nav.groups.works'), t('nav.listing')]" />
    <ListingTabs :combos="tabs.combos" :persona="tabs.persona" />
    <NCard v-if="session.ready && !accountKey">
      <EmptyState :title="t('listing.signedOut.title')" :description="t('listing.signedOut.desc')">
        <template #action>
          <NButton type="primary" @click="router.push({ name: 'login' })">{{
            t('listing.signedOut.action')
          }}</NButton>
        </template>
      </EmptyState>
    </NCard>
    <NCard v-else-if="accountKey && !official">
      <EmptyState
        :title="t('resources.persona.officialOnly')"
        :description="t('resources.persona.officialOnlyDesc')"
      />
    </NCard>
    <template v-else-if="accountKey">
      <NCard size="small" class="nw-rise">
        <div class="toolbar">
          <div class="filters">
            <NInput
              v-model:value="form.id"
              size="small"
              clearable
              :placeholder="t('resources.persona.search.idPlaceholder')"
              @keydown.enter="list.search"
            />
            <NInput
              v-model:value="form.name"
              size="small"
              clearable
              :placeholder="t('resources.persona.search.namePlaceholder')"
              @keydown.enter="list.search"
            />
            <NSelect
              v-model:value="form.status"
              size="small"
              clearable
              :options="list.statusOptions.value"
              :placeholder="t('resources.persona.search.status')"
            />
            <NButton size="small" type="primary" @click="list.search">{{
              t('resources.common.search')
            }}</NButton>
            <NButton size="small" @click="list.reset">{{ t('resources.common.reset') }}</NButton>
          </div>
          <NButton
            size="small"
            @click="router.push({ name: 'listingPersonaEdit', params: { id: 'new' } })"
          >
            <template #icon><Plus :size="14" /></template>
            {{ t('resources.persona.publish') }}
          </NButton>
        </div>
      </NCard>
      <NCard size="small" class="nw-rise table-card" :style="{ '--i': 1 }">
        <NDataTable
          remote
          :columns="columns"
          :scroll-x="tableScrollX(columns)"
          :data="[...(rows.data.value?.items ?? [])]"
          :loading="rows.loading.value"
          :row-key="(r: PersonaRow) => r.id"
          :pagination="list.pagination.value"
          size="small"
          @update:sorter="list.onSorter"
        />
      </NCard>
    </template>
    <ScheduleOnlineDialog
      :name="flow.scheduling.value?.name ?? null"
      :busy="flow.busy.value"
      @close="flow.scheduling.value = null"
      @confirm="flow.submit"
    />
  </PageLayout>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
  flex-wrap: wrap;
}

.filters {
  display: flex;
  gap: var(--nw-sp-2);
  flex-wrap: wrap;
}

.filters > :deep(.n-input),
.filters > :deep(.n-select) {
  width: 180px;
}

.table-card :deep(.ops) {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
}

.table-card :deep(.ops__tip) {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: var(--nw-text-3);
}
</style>
