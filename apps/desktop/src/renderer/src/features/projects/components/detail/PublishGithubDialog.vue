<script setup lang="ts">
/** 创建 GitHub 仓库并推送：仓库名默认取项目目录名，默认私有。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NForm, NFormItem, NInput, NSwitch } from 'naive-ui'
import AppDialog from '../../../../components/base/AppDialog.vue'
import type { GithubRepoInput } from '../../projects-api'

const REPO_NAME = /^[A-Za-z0-9._-]{1,100}$/

const props = defineProps<{ show: boolean; busy: boolean; path: string }>()
const emit = defineEmits<{ close: []; submit: [repo: GithubRepoInput] }>()
const { t } = useI18n()
const name = ref('')
const isPrivate = ref(true)

const valid = computed(
  () => REPO_NAME.test(name.value) && name.value !== '.' && name.value !== '..'
)

/** 取路径的最后一段作为默认仓库名，GitHub 不接受的字符换成短横线。 */
function folderName(path: string): string {
  const last = path.split(/[\\/]/).filter(Boolean).at(-1) ?? ''
  return last.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '')
}

watch(
  () => props.show,
  (show) => {
    if (!show) return
    name.value = folderName(props.path)
    isPrivate.value = true
  }
)

function submit(): void {
  if (valid.value && !props.busy) emit('submit', { name: name.value, private: isPrivate.value })
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('projects.detail.publish.title')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <NForm label-placement="top">
      <NFormItem
        :label="t('projects.detail.publish.name')"
        required
        :validation-status="name && !valid ? 'error' : undefined"
        :feedback="name && !valid ? t('projects.detail.publish.nameInvalid') : undefined"
      >
        <NInput v-model:value="name" class="mono" :maxlength="100" @keyup.enter="submit" />
      </NFormItem>
      <label class="switch">
        <NSwitch v-model:value="isPrivate" />
        <span>{{ t('projects.detail.publish.private') }}</span>
      </label>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!valid" :loading="busy" @click="submit">
          {{ t('projects.detail.publish.submit') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.switch {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.mono :deep(input) {
  font-family: var(--nw-mono);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
