<script setup lang="ts">
/** 导入工具栏：全选可导入的作品、已选数量、是否初始化 Git（所选作品都已有仓库时锁定），以及导入按钮。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCheckbox, NSwitch, NTooltip } from 'naive-ui'
import { Import } from 'lucide-vue-next'

const props = defineProps<{
  count: number
  allSelected: boolean
  importing: boolean
  gitReady: boolean
  initGit: boolean
  /** 所选作品中已有 Git 仓库的数量；这些作品保留原仓库，开关对它们不起作用。 */
  withGit: number
}>()
const emit = defineEmits<{
  toggleAll: [on: boolean]
  'update:initGit': [on: boolean]
  start: []
}>()
const { t } = useI18n()

/** 所选作品都已有仓库时开关没有作用，锁定为开启。 */
const allHaveGit = computed(() => props.count > 0 && props.withGit === props.count)
const locked = computed(() => !props.gitReady || allHaveGit.value || props.importing)
const hint = computed(() => {
  if (!props.gitReady) return t('projects.create.gitRequired')
  if (allHaveGit.value) return t('projects.mcstudio.gitKept')
  return props.withGit > 0 ? t('projects.mcstudio.gitPartlyKept', { n: props.withGit }) : ''
})
</script>

<template>
  <div class="toolbar">
    <NCheckbox
      :checked="allSelected"
      :indeterminate="count > 0 && !allSelected"
      :disabled="importing"
      @update:checked="(on: boolean) => emit('toggleAll', on)"
    >
      {{ t('projects.mcstudio.selectAll') }}
    </NCheckbox>
    <span class="toolbar__count">{{ t('projects.mcstudio.selected', { n: count }) }}</span>
    <span class="toolbar__spacer" />
    <NTooltip :disabled="!hint">
      <template #trigger>
        <label class="toolbar__switch">
          <NSwitch
            :value="allHaveGit || (initGit && gitReady)"
            :disabled="locked"
            @update:value="(on: boolean) => emit('update:initGit', on)"
          />
          <span>{{ t('projects.mcstudio.initGit') }}</span>
        </label>
      </template>
      {{ hint }}
    </NTooltip>
    <NButton type="primary" :disabled="count === 0" :loading="importing" @click="emit('start')">
      <template #icon><Import :size="14" /></template>
      {{ t('projects.mcstudio.import', { n: count }) }}
    </NButton>
  </div>
</template>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-2) var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
}

.toolbar__count {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.toolbar__spacer {
  flex: 1;
}

.toolbar__switch {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}
</style>
