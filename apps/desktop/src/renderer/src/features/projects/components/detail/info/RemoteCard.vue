<script setup lang="ts">
/** 远程仓库：设置或移除 origin（只改地址，不推送）；还不是仓库时提供初始化，位于上层仓库时只说明。 */
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NFormItem, NInput } from 'naive-ui'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import { useConfirm } from '../../../../../composables/use-confirm'
import { useProjectInfo } from '../../../composables/use-project-info'
import CardTitle from '../../../../../components/base/CardTitle.vue'

const props = defineProps<{ project: ProjectDetail; initializing: boolean }>()
const emit = defineEmits<{ changed: [detail: ProjectDetail]; init: [] }>()
const { t } = useI18n()
/** 占位提示里的示例地址（含 @，不能写进语言文件）。 */
const EXAMPLES = {
  https: 'https://github.com/owner/repo.git',
  ssh: 'git@github.com:owner/repo.git'
}
const confirm = useConfirm()
const info = useProjectInfo(toRef(props, 'project'), (next) => emit('changed', next))

const git = computed(() => props.project.gitDetail)
const current = computed(() => git.value?.remote ?? '')
const url = ref('')
watch(current, (value) => (url.value = value), { immediate: true })
const dirty = computed(() => url.value.trim() !== '' && url.value.trim() !== current.value)

async function remove(): Promise<void> {
  const yes = await confirm({
    title: t('projects.info.remote.remove'),
    content: t('projects.info.remote.removeConfirm', { url: current.value }),
    positiveText: t('projects.info.remote.remove')
  })
  if (yes) await info.setRemote(null)
}
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('projects.info.remote.title')" :help="t('projects.info.remote.desc')" />
    </template>
    <template v-if="!git || !git.isRepo">
      <p class="desc">{{ t('projects.info.remote.notRepo') }}</p>
      <NButton size="small" :loading="initializing" @click="emit('init')">
        {{ t('projects.info.remote.init') }}
      </NButton>
    </template>
    <p v-else-if="git.nested" class="desc">
      {{ t('projects.info.remote.nested', { root: git.root ?? '' }) }}
    </p>
    <template v-else>
      <NFormItem
        :label="t('projects.info.remote.url')"
        :feedback="t('projects.info.remote.urlHint')"
      >
        <NInput
          v-model:value="url"
          class="mono"
          :placeholder="t('projects.info.remote.placeholder', EXAMPLES)"
          clearable
          @keyup.enter="dirty && info.setRemote(url.trim())"
        />
      </NFormItem>
      <div class="actions">
        <NButton
          size="small"
          type="primary"
          :disabled="!dirty"
          :loading="info.saving.value"
          @click="info.setRemote(url.trim())"
        >
          {{ t('projects.info.save') }}
        </NButton>
        <NButton size="small" quaternary :disabled="!current || info.saving.value" @click="remove">
          {{ t('projects.info.remote.remove') }}
        </NButton>
      </div>
    </template>
  </NCard>
</template>

<style scoped>
.desc {
  margin: 0 0 var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.mono :deep(input) {
  font-family: var(--nw-mono);
}

.actions {
  display: flex;
  gap: var(--nw-sp-2);
}
</style>
