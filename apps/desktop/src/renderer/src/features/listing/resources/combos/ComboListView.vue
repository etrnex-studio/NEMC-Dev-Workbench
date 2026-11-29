<script setup lang="ts">
/** 整合包列表：说明、搜索、五列表格与行操作（docs/internal/platform/features/pe-resources.md 一 §4）。 */
import { computed, h, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCard,
  NDataTable,
  NInput,
  NSelect,
  type DataTableColumns,
  type DataTableSortState
} from 'naive-ui'
import { Link, Plus } from 'lucide-vue-next'
import type { ComboRow, ComboSortKey } from '../../../../../../shared/dto/resources'
import EmptyState from '../../../../components/base/EmptyState.vue'
import PageHeader from '../../../../components/base/PageHeader.vue'
import { useLoader } from '../../../../composables/use-request'
import PageLayout from '../../../../layouts/PageLayout.vue'
import { formatDateTimeMin } from '../../../../lib/date-format'
import { useSessionStore } from '../../../../stores/session.store'
import ApplyReviewDialog from '../../../../domains/listing/dialogs/ApplyReviewDialog.vue'
import ReasonDialog from '../../../../domains/listing/dialogs/ReasonDialog.vue'
import ScheduleOnlineDialog from '../../../../domains/listing/dialogs/ScheduleOnlineDialog.vue'
import ListingTabs from '../../tabs/ListingTabs.vue'
import { useListingTabs } from '../../tabs/use-listing-tabs'
import RowActions from '../row-actions/RowActions.vue'
import StatusTag from '../StatusTag.vue'
import { comboApi, resourcesApi } from '../resources-api'
import InviteLinkDialog from './InviteLinkDialog.vue'
import { comboRowButtons, useComboActions } from './use-combo-actions'
import { tableScrollX } from '../../../../components/base/table-width'

const STATUSES = ['online', 'accept', 'reject', 'reviewing', 'init'] as const
const PAGE_SIZES = [10, 20, 50]

const { t } = useI18n()
const router = useRouter()
const tabs = useListingTabs()
const context = useLoader(() => resourcesApi.context())
const query = reactive({ keyword: '', statuses: [] as string[] })
const applied = ref({ keyword: '', statuses: [] as string[] })
const page = ref(1)
const span = ref(10)
const sort = ref<{ key: ComboSortKey; order: 'ASC' | 'DESC' } | undefined>()
const inviting = ref(false)

const rows = useLoader(() =>
  comboApi.list({
    ...applied.value,
    start: (page.value - 1) * span.value,
    span: span.value,
    sort: sort.value
  })
)
const reload = () => void rows.load()
const actions = useComboActions(context.data, reload)

const statusOptions = computed(() => [
  { value: 'all', label: t('resources.combo.search.all') },
  ...STATUSES.map((s) => ({ value: s, label: t(`resources.status.combo.${s}`) }))
])

function search(): void {
  applied.value = { keyword: query.keyword.trim(), statuses: [...query.statuses] }
  page.value = 1
  reload()
}

function reset(): void {
  query.keyword = ''
  query.statuses = []
  search()
}

function onSort(state: DataTableSortState | null): void {
  const key = state?.columnKey as ComboSortKey | undefined
  sort.value =
    state?.order && key ? { key, order: state.order === 'ascend' ? 'ASC' : 'DESC' } : undefined
  reload()
}

const sortOrder = (key: ComboSortKey) =>
  sort.value?.key === key ? (sort.value.order === 'ASC' ? 'ascend' : 'descend') : false

const nameCell = (r: ComboRow) =>
  h('div', { class: 'name-cell' }, [
    h('span', { class: 'name-cell__name' }, r.name),
    h('small', r.id)
  ])

const columns = computed<DataTableColumns<ComboRow>>(() => [
  {
    title: t('resources.combo.columns.name'),
    key: 'name',
    minWidth: 200,
    sorter: true,
    sortOrder: sortOrder('name'),
    render: nameCell
  },
  {
    title: t('resources.combo.columns.createdAt'),
    key: 'createdAt',
    width: 150,
    sorter: true,
    sortOrder: sortOrder('createdAt'),
    render: (r) => formatDateTimeMin(r.createdAt)
  },
  {
    title: t('resources.combo.columns.reviewAppliedAt'),
    key: 'reviewAppliedAt',
    width: 150,
    sorter: true,
    sortOrder: sortOrder('reviewAppliedAt'),
    render: (r) => formatDateTimeMin(r.reviewAppliedAt)
  },
  {
    title: t('resources.combo.columns.status'),
    key: 'status',
    width: 130,
    sorter: true,
    sortOrder: sortOrder('status'),
    render: (r) => h(StatusTag, { status: r.status, set: 'combo' })
  },
  {
    title: t('resources.common.actions'),
    key: 'actions',
    minWidth: 320,
    render: (r) =>
      h(RowActions, {
        buttons: comboRowButtons(r, actions, {
          t,
          selfTest: context.data.value?.selfTestEnabled ?? true
        })
      })
  }
])

const pagination = computed(() => ({
  page: page.value,
  pageSize: span.value,
  pageSizes: PAGE_SIZES,
  showSizePicker: true,
  itemCount: rows.data.value?.total ?? 0,
  showQuickJumper: true,
  prefix: ({ itemCount }: { itemCount?: number }) =>
    t('resources.common.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => {
    page.value = p
    reload()
  },
  onUpdatePageSize: (size: number) => {
    span.value = size
    page.value = 1
    reload()
  }
}))

// 切换账号时清掉上一个账号的列表再读取
const session = useSessionStore()
const accountKey = computed(() => session.view?.activeId ?? null)
watch(
  accountKey,
  (key) => {
    context.reset()
    rows.reset()
    page.value = 1
    if (!key) return
    void context.load()
    reload()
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
    <NCard v-else-if="accountKey" size="small" class="nw-rise">
      <div class="toolbar">
        <NInput
          v-model:value="query.keyword"
          clearable
          class="toolbar__keyword"
          :placeholder="t('resources.combo.search.keywordPlaceholder')"
          @keyup.enter="search"
        />
        <NSelect
          v-model:value="query.statuses"
          multiple
          clearable
          max-tag-count="responsive"
          class="toolbar__status"
          :options="statusOptions"
          :placeholder="t('resources.combo.search.status')"
        />
        <NButton type="primary" secondary @click="search">{{
          t('resources.common.search')
        }}</NButton>
        <NButton @click="reset">{{ t('resources.common.reset') }}</NButton>
        <span class="toolbar__spacer" />
        <NButton @click="inviting = true"
          ><Link :size="14" />{{ t('resources.combo.openInvite') }}</NButton
        >
        <NButton
          type="primary"
          @click="router.push({ name: 'listingComboEdit', params: { id: 'new' } })"
          ><Plus :size="14" />{{ t('resources.combo.create') }}</NButton
        >
      </div>
      <NDataTable
        remote
        :columns="columns"
        :scroll-x="tableScrollX(columns)"
        :data="[...(rows.data.value?.items ?? [])]"
        :loading="rows.loading.value"
        :row-key="(r: ComboRow) => r.id"
        :pagination="pagination"
        size="small"
        @update:sorter="onSort"
      />
    </NCard>
    <ApplyReviewDialog
      :name="actions.review.target.value?.name ?? null"
      :busy="actions.review.busy.value"
      @close="actions.review.target.value = null"
      @confirm="actions.review.submit"
    />
    <ScheduleOnlineDialog
      :name="actions.online.scheduling.value?.name ?? null"
      :busy="actions.online.busy.value"
      @close="actions.online.scheduling.value = null"
      @confirm="actions.online.submit"
    />
    <ReasonDialog
      :show="actions.reason.value !== null"
      :title="
        t(
          actions.reason.value?.kind === 'exempt'
            ? 'resources.combo.actions.exempt'
            : 'resources.combo.actions.urgent'
        )
      "
      :message="actions.reasonTip.value"
      :placeholder="
        actions.reason.value?.kind === 'urgent'
          ? t('resources.combo.confirm.urgentPlaceholder')
          : ''
      "
      :required="t('resources.combo.confirm.reasonRequired')"
      :maxlength="500"
      :busy="actions.reasonBusy.value"
      @close="actions.reason.value = null"
      @submit="actions.submitReason"
    />
    <InviteLinkDialog :show="inviting" @close="inviting = false" />
  </PageLayout>
</template>

<style scoped>
.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  margin-bottom: var(--nw-sp-3);
}

.toolbar__keyword {
  width: 220px;
}

.toolbar__status {
  width: 260px;
}

.toolbar__spacer {
  flex: 1;
}

:deep(.name-cell) {
  display: grid;
  gap: 2px;
  min-width: 0;
}

:deep(.name-cell__name) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

:deep(.name-cell small) {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
