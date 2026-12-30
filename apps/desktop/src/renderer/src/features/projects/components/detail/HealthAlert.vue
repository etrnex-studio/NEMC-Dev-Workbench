<script setup lang="ts">
/** 项目目录不可用时的提示与修复操作：重新定位、重新写入标记或从工作台移除。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import type { ProjectCard } from '../../../../../../shared/dto/projects'
import { fixesOf, type HealthFix } from '../../labels'

const props = defineProps<{ project: ProjectCard; busy: boolean }>()
const emit = defineEmits<{ relocate: []; repair: []; remove: [] }>()
const { t } = useI18n()

const fixes = computed(() => fixesOf(props.project.health))
const tone = computed(() => (props.project.health === 'missing_dir' ? 'error' : 'warning'))

function fix(kind: HealthFix): void {
  if (kind === 'relocate') emit('relocate')
  else emit('repair')
}
</script>

<template>
  <NAlert :type="tone" :title="t(`projects.health.${project.health}`)" class="nw-rise">
    <div class="health">
      <p>{{ t(`projects.healthHint.${project.health}`) }}</p>
      <p class="health__path">{{ project.path }}</p>
      <div class="health__actions">
        <NButton
          v-for="(kind, i) in fixes"
          :key="kind"
          size="small"
          :type="i === 0 ? 'primary' : 'default'"
          :loading="busy"
          @click="fix(kind)"
        >
          {{ t(`projects.actions.${kind}`) }}
        </NButton>
        <NButton size="small" :disabled="busy" @click="emit('remove')">
          {{ t('projects.actions.remove') }}
        </NButton>
      </div>
    </div>
  </NAlert>
</template>

<style scoped>
.health {
  display: grid;
  gap: var(--nw-sp-2);
}

.health p {
  margin: 0;
}

.health__path {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  overflow-wrap: anywhere;
}

.health__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}
</style>
