<script setup lang="ts">
/** 项目类型的分段选择：新建时列出全部类型，导入时只列出与识别结果同一类的类型。 */
import { useI18n } from 'vue-i18n'
import { NTab, NTabs } from 'naive-ui'
import type { ProjectType } from '../../../../../../shared/dto/projects'

defineProps<{ options: readonly ProjectType[] }>()
const model = defineModel<ProjectType | null>({ required: true })
const { t } = useI18n()
</script>

<template>
  <NTabs
    :value="model ?? undefined"
    type="segment"
    size="small"
    @update:value="(next: ProjectType) => (model = next)"
  >
    <NTab v-for="type in options" :key="type" :name="type">
      {{ t(`projects.types.${type}`) }}
    </NTab>
  </NTabs>
</template>
