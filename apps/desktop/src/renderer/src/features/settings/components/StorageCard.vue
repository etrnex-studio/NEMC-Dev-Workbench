<script setup lang="ts">
/** 存储：测试存档与运行日志的默认位置（默认资源库，可迁移），各类占用与清理；测试存档在项目里逐个删除。 */
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NTag, useDialog } from 'naive-ui'
import type { StorageCategory } from '../../../../../shared/dto/storage'
import { formatBytes } from '../../../components/base/format-bytes'
import { useStorage } from '../composables/use-tools'
import { toolsApi } from '../tools-api'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import HelpTip from '../../../components/base/HelpTip.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import InfoRow from '../../../components/base/InfoRow.vue'
import InfoRows from '../../../components/base/InfoRows.vue'

const { t } = useI18n()
const dialog = useDialog()
/** revision 变化（资源库刚设置或换了位置）时重新读取。 */
const props = defineProps<{ revision: number }>()
const storage = useStorage()
watch(() => props.revision, storage.load)
const CATEGORIES: readonly StorageCategory[] = ['saves', 'logs', 'cache', 'appLogs', 'toolkits']
const CATEGORY_TONES: Readonly<Record<StorageCategory, string>> = {
  saves: 'var(--nw-primary)',
  toolkits: 'var(--nw-info)',
  cache: 'var(--nw-warning)',
  logs: 'var(--nw-purple)',
  appLogs: 'var(--nw-cyan)'
}
const totalBytes = computed(() => {
  const usage = storage.overview.value?.usage
  if (!usage) return 0
  return CATEGORIES.reduce((sum, c) => sum + usage[c], 0)
})
const barSegments = computed(() => {
  const usage = storage.overview.value?.usage
  if (!usage || totalBytes.value <= 0) return []
  return CATEGORIES.filter((c) => usage[c] > 0).map((c) => ({
    key: c,
    color: CATEGORY_TONES[c],
    pct: Math.max((usage[c] / totalBytes.value) * 100, 2)
  }))
})
/** 不在这里清理的类别与它们的说明。 */
const NOTES: Partial<Record<StorageCategory, string>> = {
  saves: 'settings.storage.savesNote',
  toolkits: 'settings.storage.toolkitsNote'
}

function clean(category: StorageCategory): void {
  if (category === 'saves' || category === 'toolkits') return
  dialog.warning({
    title: t(`settings.storage.clean.${category}`),
    content: t(`settings.storage.confirm.${category}`),
    positiveText: t(`settings.storage.clean.${category}`),
    negativeText: t('common.cancel'),
    onPositiveClick: () => void storage.clean(category)
  })
}

onMounted(storage.load)
onBeforeUnmount(toolsApi.onTestingChanged(() => void storage.load()))
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('settings.storage.title')" :help="t('settings.storage.help')" />
    </template>
    <template #header-extra>
      <div class="header-extra">
        <span v-if="storage.overview.value" class="total-bytes">
          {{ formatBytes(totalBytes) }}
        </span>
        <NTag v-if="storage.overview.value" size="small" :bordered="false">
          {{
            t(
              storage.overview.value.custom ? 'settings.storage.custom' : 'settings.storage.library'
            )
          }}
        </NTag>
      </div>
    </template>
    <AsyncReveal :ready="storage.overview.value !== null || storage.needsLibrary.value">
      <p v-if="storage.needsLibrary.value" class="desc">{{ t('settings.storage.needsLibrary') }}</p>
      <div v-else-if="storage.overview.value" class="body">
        <div class="root">
          <InfoRows>
            <InfoRow :label="t('settings.storage.path')" :path="storage.overview.value.root" />
          </InfoRows>
          <div class="actions">
            <NButton size="small" @click="storage.open">{{ t('settings.storage.open') }}</NButton>
            <NButton
              size="small"
              :loading="storage.busy.value"
              :disabled="storage.overview.value.busy"
              @click="storage.choose"
            >
              {{ t('settings.storage.move') }}
            </NButton>
            <NButton
              v-if="storage.overview.value.custom"
              size="small"
              quaternary
              :disabled="storage.overview.value.busy || storage.busy.value"
              @click="storage.reset"
            >
              {{ t('settings.storage.reset') }}
            </NButton>
          </div>
        </div>
        <div v-if="barSegments.length" class="usage-bar" aria-hidden="true">
          <span
            v-for="seg in barSegments"
            :key="seg.key"
            class="usage-bar__seg"
            :style="{ flexGrow: seg.pct, background: seg.color }"
          />
        </div>
        <ul class="usage">
          <li v-for="c in CATEGORIES" :key="c" class="usage__row">
            <span class="usage__name">
              <i class="usage__dot" :style="{ background: CATEGORY_TONES[c] }" aria-hidden="true" />
              {{ t(`settings.storage.categories.${c}`) }}
              <HelpTip v-if="NOTES[c]" :text="t(NOTES[c] ?? '')" />
            </span>
            <span class="usage__size">{{ formatBytes(storage.overview.value.usage[c]) }}</span>
            <span v-if="NOTES[c]" />
            <NButton
              v-else
              size="tiny"
              quaternary
              :disabled="storage.busy.value || (c === 'logs' && storage.overview.value.busy)"
              @click="clean(c)"
            >
              {{ t(`settings.storage.clean.${c}`) }}
            </NButton>
          </li>
        </ul>
        <p v-if="storage.overview.value.busy" class="desc">{{ t('settings.storage.busy') }}</p>
      </div>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.desc {
  margin: 0 0 var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.root {
  display: grid;
  gap: var(--nw-sp-3);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.header-extra {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.total-bytes {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-2);
}

.usage-bar {
  display: flex;
  gap: 2px;
  height: 6px;
  border-radius: 3px;
  overflow: hidden;
  background: var(--nw-bg-sunken);
}

.usage-bar__seg {
  min-width: 4px;
  transition: flex-grow var(--nw-dur) var(--nw-ease);
}

.usage {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 4px var(--nw-sp-5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.usage__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 76px max-content;
  align-items: center;
  gap: var(--nw-sp-2);
  min-height: 28px;
}

.usage__size {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  font-variant-numeric: tabular-nums;
  color: var(--nw-text-2);
  text-align: right;
  white-space: nowrap;
}

.usage__name {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  font-size: var(--nw-fs-sm);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.usage__dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex: none;
}
</style>
