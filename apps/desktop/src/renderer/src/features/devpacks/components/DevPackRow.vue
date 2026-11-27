<script setup lang="ts">
/**
 * 版本列表中的一行：主版本号醒目、补丁号淡化，缺文件或校验未通过时版本号为红色；默认版本只以底色高亮。
 * 标签顺序固定（来源、问题、默认、只标官方最新版本的金色“最新”），右侧依次为占用空间、启动与更多操作。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, NTag, NTooltip } from 'naive-ui'
import { Ellipsis, Play } from 'lucide-vue-next'
import type { DevPackVersion } from '../../../../../shared/dto/devpacks'
import { formatBytes } from '../../../components/base/format-bytes'

const props = defineProps<{
  version: DevPackVersion
  /** 这个版本是手动设为默认的，不是自动选择的。 */
  pinned: boolean
  launching: boolean
  verifyDisabled: boolean
  /** 占用空间（字节）；统计中为 null。 */
  size: number | null
  /** 本次运行中完整性校验未通过。 */
  verifyFailed: boolean
}>()
const emit = defineEmits<{ launch: []; setDefault: []; open: []; verify: [] }>()
const { t } = useI18n()

/** 3.10.0.467018 → 3.10 与 .0.467018；不是数字版本时整体作为主版本号。 */
const parts = computed(() => {
  const match = /^(\d+\.\d+)(\..*)?$/.exec(props.version.version)
  return match
    ? { main: match[1], build: match[2] ?? '' }
    : { main: props.version.version, build: '' }
})
/** 问题标签与说明：缺文件（含缺可执行文件）、更新未完成、校验未通过、没有清单；完整的版本不显示标签。 */
const problem = computed(() => {
  const v = props.version
  if (v.status === 'incomplete') {
    const note =
      v.missing > 0 ? t('devpacks.card.missing', { count: v.missing }) : t('devpacks.card.noExe')
    return { label: t('devpacks.problems.missing'), note, tone: 'error' as const }
  }
  if (v.updating) {
    const note = t('devpacks.card.updating')
    return { label: t('devpacks.problems.updating'), note, tone: 'warning' as const }
  }
  if (props.verifyFailed) {
    return { label: t('devpacks.problems.verifyFailed'), note: '', tone: 'error' as const }
  }
  if (v.fileCount === null) {
    const note = t('devpacks.card.noManifest')
    return { label: t('devpacks.problems.noManifest'), note, tone: 'default' as const }
  }
  return null
})
const broken = computed(() => problem.value?.tone === 'error')
const menu = computed(() => [
  {
    key: 'setDefault',
    label: t('devpacks.actions.setDefault'),
    disabled: props.version.isDefault && props.pinned
  },
  { key: 'open', label: t('devpacks.actions.openFolder') },
  {
    key: 'verify',
    label: t('devpacks.actions.verify'),
    disabled: props.verifyDisabled || props.version.fileCount === null
  }
])

function onMenu(key: string | number): void {
  if (key === 'setDefault') emit('setDefault')
  else if (key === 'open') emit('open')
  else emit('verify')
}
</script>

<template>
  <div class="row" :class="{ 'is-default': version.isDefault, 'is-broken': broken }">
    <div class="row__version" :title="version.path">
      <span class="row__main">{{ parts.main }}</span>
      <span class="row__build">{{ parts.build }}</span>
    </div>
    <div class="row__tags">
      <NTag size="small" :bordered="false">{{ t(`devpacks.source.${version.source}`) }}</NTag>
      <NTooltip v-if="problem" :disabled="!problem.note">
        <template #trigger>
          <NTag size="small" :type="problem.tone" :bordered="false">{{ problem.label }}</NTag>
        </template>
        {{ problem.note }}
      </NTooltip>
      <NTag v-if="version.isDefault" size="small" type="primary" :bordered="false">
        {{ t('devpacks.defaultTag') }}
      </NTag>
      <span v-if="version.isLatest" class="latest">{{ t('devpacks.latestTag') }}</span>
    </div>
    <span class="row__size" :class="{ 'is-pending': size === null }">
      {{ size === null ? t('devpacks.size.pending') : formatBytes(size) }}
    </span>
    <NButton
      size="small"
      type="primary"
      secondary
      :disabled="version.status === 'incomplete'"
      :loading="launching"
      @click="emit('launch')"
    >
      <template #icon><Play :size="13" /></template>
      {{ t('devpacks.actions.launch') }}
    </NButton>
    <NDropdown trigger="click" :options="menu" @select="onMenu">
      <NButton quaternary size="small" :aria-label="t('devpacks.actions.more')">
        <template #icon><Ellipsis :size="14" /></template>
      </NButton>
    </NDropdown>
  </div>
</template>

<style scoped>
/* 版本号、标签、（弹性空白）、大小、启动、更多：各行的列宽一致，大小与按钮上下对齐 */
.row {
  display: grid;
  grid-template-columns: 150px 1fr 88px auto auto;
  align-items: center;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border-radius: var(--nw-radius-md);
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.row:hover {
  background: var(--nw-bg-strong);
}

.row.is-default {
  background: var(--nw-primary-soft);
}

.row__version {
  display: inline-flex;
  align-items: baseline;
  min-width: 0;
  overflow: hidden;
  font-family: var(--nw-mono);
  white-space: nowrap;
}

.row__main {
  font-size: var(--nw-fs-md);
  font-weight: 600;
}

.row__build {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.row.is-broken .row__main,
.row.is-broken .row__build {
  color: var(--nw-error);
}

.row__tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1);
  min-width: 0;
}

/* “最新”用金色强调，只用于这里 */
.latest {
  padding: 0 7px;
  border: 1px solid var(--nw-gold);
  border-radius: var(--nw-radius-sm);
  background: var(--nw-gold-soft);
  color: var(--nw-gold);
  font-size: 12px;
  font-weight: 600;
  line-height: 20px;
}

.row__size {
  color: var(--nw-text-2);
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

.row__size.is-pending {
  color: var(--nw-text-3);
}
</style>
