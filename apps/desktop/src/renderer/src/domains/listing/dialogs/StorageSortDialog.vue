<script setup lang="ts">
/** 联机大厅存储数据支持排序配置：两组 key，增删即时提交，关闭后刷新列表（components.md §4.3.16）。 */
import { reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NTag, useMessage } from 'naive-ui'
import type { ListingRowView, LobbyEnv } from '../../../../../shared/dto/listing'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useRequest } from '../../../composables/use-request'
import { listingApi } from '../listing-api'

const ENVS: readonly LobbyEnv[] = ['selfTest', 'obt']

const props = defineProps<{ row: ListingRowView | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const message = useMessage()
const { run } = useRequest()
const keys = reactive<Record<LobbyEnv, string[]>>({ selfTest: [], obt: [] })
const editing = ref<LobbyEnv | null>(null)
const draft = ref('')

watch(
  () => props.row,
  (row) => {
    keys.selfTest = [...(row?.lobbySortKeys.selfTest ?? [])]
    keys.obt = [...(row?.lobbySortKeys.obt ?? [])]
    editing.value = null
  }
)

function startAdd(env: LobbyEnv): void {
  editing.value = env
  draft.value = ''
}

async function change(env: LobbyEnv, key: string, add: boolean): Promise<void> {
  const row = props.row
  if (!row) return
  const done = await run(
    () => listingApi.sortKey(row.id, { add, env, key }),
    t(add ? 'listing.dialogs.storage.added' : 'listing.dialogs.storage.removed')
  )
  if (done === undefined) return
  keys[env] = add ? [...keys[env], key] : keys[env].filter((k) => k !== key)
}

async function commit(env: LobbyEnv): Promise<void> {
  const key = draft.value.trim()
  editing.value = null
  if (!key) return
  if (keys[env].includes(key)) return void message.warning(t('listing.dialogs.storage.exists'))
  await change(env, key, true)
}
</script>

<template>
  <AppDialog
    :show="row !== null"
    :title="t('listing.dialogs.storage.title')"
    size="lg"
    @close="emit('close')"
  >
    <div class="storage">
      <section v-for="env in ENVS" :key="env" class="storage__group">
        <h4>{{ t(`listing.dialogs.storage.${env}`) }}</h4>
        <div class="storage__keys">
          <TransitionGroup name="nw-fade">
            <NTag
              v-for="key in keys[env]"
              :key="key"
              closable
              :bordered="false"
              @close="change(env, key, false)"
              >{{ key }}</NTag
            >
          </TransitionGroup>
          <NInput
            v-if="editing === env"
            v-model:value="draft"
            autofocus
            size="small"
            class="storage__input"
            :maxlength="100"
            @keydown.enter.prevent="commit(env)"
            @blur="editing = null"
          />
          <NButton v-else size="small" dashed @click="startAdd(env)">{{
            t('listing.dialogs.storage.add')
          }}</NButton>
        </div>
      </section>
    </div>
  </AppDialog>
</template>

<style scoped>
.storage {
  display: grid;
  gap: var(--nw-sp-4);
}

.storage__group h4 {
  margin: 0 0 var(--nw-sp-2);
  font-size: var(--nw-fs-sm);
  font-weight: 500;
}

.storage__keys {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.storage__input {
  width: 160px;
}
</style>
