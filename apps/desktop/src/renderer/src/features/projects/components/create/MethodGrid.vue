<script setup lang="ts">
/** 第一步：选择创建方式；不可用的方式置灰，并说明原因或标注“规划中”。 */
import { computed, type Component } from 'vue'
import { useI18n } from 'vue-i18n'
import { Cloud, FileArchive, FilePlus2, FolderInput, GitFork, Import } from 'lucide-vue-next'
import MethodOption from './MethodOption.vue'
import type { CreateMethod, MethodKey } from './use-create-wizard'

interface MethodDef {
  readonly key: MethodKey
  readonly icon: Component
  readonly planned?: boolean
}

const METHODS: readonly MethodDef[] = [
  { key: 'template', icon: FilePlus2 },
  { key: 'register', icon: FolderInput },
  { key: 'mcstudio', icon: Import },
  { key: 'clone', icon: GitFork },
  { key: 'archive', icon: FileArchive },
  { key: 'platform', icon: Cloud }
]

const props = defineProps<{ value: CreateMethod | null; gitAvailable: boolean }>()
const emit = defineEmits<{ select: [method: CreateMethod | 'mcstudio'] }>()
const { t } = useI18n()

const options = computed(() =>
  METHODS.map((m) => {
    const noGit = m.key === 'clone' && !props.gitAvailable
    return {
      ...m,
      disabled: Boolean(m.planned) || noGit,
      badge: m.planned ? t('projects.create.planned') : undefined,
      description: noGit
        ? t('projects.create.gitRequired')
        : t(`projects.create.methods.${m.key}.desc`)
    }
  })
)

function select(key: MethodKey): void {
  emit('select', key)
}
</script>

<template>
  <div class="methods" role="radiogroup">
    <MethodOption
      v-for="m in options"
      :key="m.key"
      :icon="m.icon"
      :title="t(`projects.create.methods.${m.key}.title`)"
      :description="m.description"
      :active="value === m.key"
      :disabled="m.disabled"
      :badge="m.badge"
      @select="select(m.key)"
    />
  </div>
</template>

<style scoped>
.methods {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--nw-sp-2);
}
</style>
