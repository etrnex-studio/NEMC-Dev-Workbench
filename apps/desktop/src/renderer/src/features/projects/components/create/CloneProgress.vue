<script setup lang="ts">
/** 克隆进行中：当前阶段与百分比（来自 git clone --progress），以及取消。 */
import { onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NProgress } from 'naive-ui'
import type { CloneProgress } from '../../../../../../shared/dto/projects'
import { projectsApi } from '../../projects-api'

const { t } = useI18n()
const progress = ref<CloneProgress | null>(null)
const cancelling = ref(false)

const off = projectsApi.onCloneProgress((next) => (progress.value = next))
onBeforeUnmount(off)

async function cancel(): Promise<void> {
  cancelling.value = true
  await projectsApi.cancelClone()
}
</script>

<template>
  <div class="clone-progress">
    <div class="clone-progress__head">
      <span>{{ t(`projects.create.cloneProgress.${progress?.phase ?? 'starting'}`) }}</span>
      <span v-if="progress" class="mono">{{ `${progress.percent}%` }}</span>
    </div>
    <NProgress
      type="line"
      :percentage="progress?.percent ?? 0"
      :show-indicator="false"
      :processing="!progress"
    />
    <div class="clone-progress__foot">
      <span class="hint">{{ t('projects.create.cloneProgress.hint') }}</span>
      <NButton size="small" :loading="cancelling" @click="cancel">
        {{ t('projects.create.cloneProgress.cancel') }}
      </NButton>
    </div>
  </div>
</template>

<style scoped>
.clone-progress {
  display: grid;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
}

.clone-progress__head,
.clone-progress__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--nw-sp-3);
}

.hint {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.mono {
  font-family: var(--nw-mono);
}
</style>
