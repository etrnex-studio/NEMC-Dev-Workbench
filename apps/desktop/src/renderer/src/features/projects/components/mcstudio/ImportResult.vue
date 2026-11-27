<script setup lang="ts">
/** 导入结果：已导入的项目可以直接打开，失败的作品列出原因。 */
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import type { ImportSummary } from '../../../../../../shared/dto/projects'
import { useRequest } from '../../../../composables/use-request'

defineProps<{ summary: ImportSummary }>()
const emit = defineEmits<{ open: [id: string] }>()
const { t } = useI18n()
const { failureText } = useRequest()
</script>

<template>
  <div class="result nw-rise">
    <NAlert
      v-if="summary.imported.length"
      type="success"
      :title="t('projects.mcstudio.result.imported', { n: summary.imported.length })"
    >
      <div class="result__links">
        <NButton
          v-for="project in summary.imported"
          :key="project.id"
          text
          type="primary"
          @click="emit('open', project.id)"
        >
          {{ project.name }}
        </NButton>
      </div>
    </NAlert>
    <NAlert
      v-else-if="!summary.failed.length"
      type="info"
      :title="t('projects.mcstudio.result.none')"
    />
    <NAlert
      v-if="summary.failed.length"
      type="error"
      :title="t('projects.mcstudio.result.failed', { n: summary.failed.length })"
    >
      <ul class="result__failed">
        <li v-for="item in summary.failed" :key="item.key">
          <b>{{ item.name }}</b>
          <span>{{ failureText(item) }}</span>
        </li>
      </ul>
    </NAlert>
  </div>
</template>

<style scoped>
.result {
  display: grid;
  gap: var(--nw-sp-2);
}

.result__links {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-1) var(--nw-sp-4);
}

.result__failed {
  display: grid;
  gap: var(--nw-sp-1);
  margin: 0;
  padding-left: var(--nw-sp-4);
}

.result__failed li {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}

.result__failed span {
  color: var(--nw-text-2);
}
</style>
