<script setup lang="ts">
/** 协作成员管理：说明、本地搜索、本人核心开关、添加成员与成员表（account-center.md §8）。 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NCheckbox, NDataTable, NInput, NInputGroup } from 'naive-ui'
import { UserPlus } from 'lucide-vue-next'
import type { MemberView } from '../../../../../shared/dto/developer'
import { useLoader } from '../../../composables/use-request'
import { useMemberActions } from '../composables/use-member-actions'
import { useMemberColumns } from '../composables/use-member-columns'
import { developerApi } from '../developer-api'
import AddMemberDialog from './AddMemberDialog.vue'
import MemberPermissionDialog from './MemberPermissionDialog.vue'
import { tableScrollX } from '../../../components/base/table-width'

// 平台上限 50 人；列表一次取回全部成员，分页在本地做
const LIMIT = 50
const PAGE_SIZE = 10

const { t } = useI18n()
const list = useLoader(() => developerApi.members())
const view = computed(() => list.data.value)
const keyword = ref('')
const applied = ref('')
const page = ref(1)
const adding = ref(false)
const editing = ref<MemberView | null>(null)

const actions = useMemberActions(() => list.load())
const columns = useMemberColumns(view, { actions, permission: (m) => (editing.value = m) })

const full = computed(() => (view.value?.count ?? 0) >= LIMIT)
const members = computed(() => view.value?.members ?? [])
const rows = computed(() =>
  members.value.filter((m) => !applied.value || m.nickname.includes(applied.value))
)
const pagination = computed(() => ({
  page: page.value,
  pageSize: PAGE_SIZE,
  showQuickJumper: true,
  prefix: ({ itemCount }: { itemCount?: number }) => t('developer.total', { n: itemCount ?? 0 }),
  onUpdatePage: (p: number) => (page.value = p)
}))

/** 搜索只在已取回的列表中按昵称包含过滤，不请求接口。 */
function applySearch(): void {
  applied.value = keyword.value.trim()
  page.value = 1
}

function clearSearch(): void {
  keyword.value = ''
  applySearch()
}

function locate(nickname: string): void {
  adding.value = false
  keyword.value = nickname
  applySearch()
}

function closePermission(): void {
  editing.value = null
  void list.load()
}

function onAdded(): void {
  adding.value = false
  void list.load()
}

onMounted(() => void list.load())
</script>

<template>
  <div class="members">
    <NCard class="nw-rise" :style="{ '--i': 0 }">
      <div class="toolbar">
        <NInputGroup class="toolbar__search">
          <NInput
            v-model:value="keyword"
            :maxlength="16"
            clearable
            :placeholder="t('developer.members.searchPlaceholder')"
            @keyup.enter="applySearch"
            @clear="clearSearch"
          />
          <NButton @click="applySearch">{{ t('developer.members.search') }}</NButton>
        </NInputGroup>
        <NCheckbox
          :checked="view?.selfCore ?? false"
          :disabled="!view"
          @update:checked="actions.toggleSelfCore"
          >{{ t('developer.members.selfCore') }}</NCheckbox
        >
        <span class="toolbar__spacer" />
        <span v-if="full" class="toolbar__limit">{{ t('developer.members.limit') }}</span>
        <NButton type="primary" :disabled="full || !view" @click="adding = true">
          <template #icon><UserPlus :size="14" /></template>
          {{ t('developer.members.add') }}
        </NButton>
      </div>
    </NCard>
    <NCard class="table nw-rise" :style="{ '--i': 1 }">
      <NDataTable
        :columns="columns"
        :scroll-x="tableScrollX(columns)"
        :data="rows"
        :loading="list.loading.value"
        :row-key="(m: MemberView) => m.key"
        :pagination="pagination"
        size="small"
      >
        <template #empty>
          <span class="table__empty">{{
            applied ? t('developer.members.noMatch') : t('developer.members.empty')
          }}</span>
        </template>
      </NDataTable>
    </NCard>
    <AddMemberDialog
      :show="adding"
      :existing="members.map((m) => m.nickname)"
      @close="adding = false"
      @added="onAdded"
      @locate="locate"
    />
    <MemberPermissionDialog
      v-if="view"
      :member="editing"
      :members="members"
      :config="view.config"
      @close="closePermission"
    />
  </div>
</template>

<style scoped>
.members {
  display: grid;
  gap: var(--nw-sp-4);
}

.toolbar {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-4);
  flex-wrap: wrap;
}

.toolbar__search {
  width: 320px;
}

.toolbar__spacer {
  flex: 1;
}

.toolbar__limit,
.table__empty {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.table :deep(.member-cell),
.table :deep(.member-ops),
.table :deep(.member-auth) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.table :deep(.member-auth__hint) {
  color: var(--nw-warning);
  cursor: help;
}
</style>
