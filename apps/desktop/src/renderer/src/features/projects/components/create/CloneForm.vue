<script setup lang="ts">
/** 克隆 Git 仓库：已登录 GitHub 时默认从可访问的仓库中选择，也可以直接输入 https 地址。 */
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NForm, NFormItem, NInput, NTab, NTabs } from 'naive-ui'
import GithubRepoPicker from './GithubRepoPicker.vue'
import { cloneUrlValid, useWizard } from './use-create-wizard'

type Source = 'github' | 'url'

const props = defineProps<{ githubSignedIn: boolean }>()
const emit = defineEmits<{ leave: [] }>()
const { t } = useI18n()
const router = useRouter()
const wizard = useWizard()
const source = ref<Source>(props.githubSignedIn ? 'github' : 'url')
let userPicked = false
watch(
  () => props.githubSignedIn,
  (signedIn) => {
    if (!userPicked) source.value = signedIn ? 'github' : 'url'
  }
)
const url = computed({
  get: () => wizard.clone.url,
  set: (value: string) => void (wizard.clone.url = value)
})
const invalid = computed(() => url.value.trim() !== '' && !cloneUrlValid(url.value))

function switchSource(next: Source): void {
  userPicked = true
  source.value = next
  url.value = ''
}

function toSettings(): void {
  emit('leave')
  void router.push({ name: 'settings', query: { tab: 'vcs' } })
}
</script>

<template>
  <div class="clone">
    <NTabs
      :value="source"
      type="segment"
      size="small"
      class="clone__source"
      @update:value="switchSource"
    >
      <NTab name="github">{{ t('projects.create.github.fromGithub') }}</NTab>
      <NTab name="url">{{ t('projects.create.github.fromUrl') }}</NTab>
    </NTabs>
    <NForm label-placement="top">
      <template v-if="source === 'github'">
        <NAlert v-if="!githubSignedIn" type="info" :show-icon="false" class="clone__alert">
          {{ t('projects.create.github.signedOut') }}
          <NButton text type="primary" @click="toSettings">
            {{ t('projects.create.github.toSettings') }}
          </NButton>
        </NAlert>
        <NFormItem
          v-else
          :label="t('projects.create.github.repo')"
          required
          :feedback="t('projects.create.clone.hint')"
        >
          <GithubRepoPicker v-model="url" />
        </NFormItem>
      </template>
      <NFormItem
        v-else
        :label="t('projects.create.clone.url')"
        required
        :validation-status="invalid ? 'error' : undefined"
        :feedback="
          invalid ? t('projects.create.clone.urlInvalid') : t('projects.create.clone.hint')
        "
      >
        <NInput v-model:value="url" class="mono" :placeholder="'https://'" clearable />
      </NFormItem>
    </NForm>
  </div>
</template>

<style scoped>
.clone {
  display: grid;
  gap: var(--nw-sp-3);
}

.clone__source {
  width: auto;
  justify-self: start;
}

.clone__alert {
  margin-bottom: var(--nw-sp-2);
}

.mono :deep(input) {
  font-family: var(--nw-mono);
}
</style>
