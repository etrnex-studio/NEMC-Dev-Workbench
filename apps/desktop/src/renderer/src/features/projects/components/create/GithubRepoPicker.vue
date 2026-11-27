<script setup lang="ts">
/** 从当前 GitHub 账号可访问的仓库中选择一个；选中后给出它的克隆地址。 */
import { computed, h, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSelect, NTag, type SelectOption } from 'naive-ui'
import type { GithubRepoView } from '../../../../../../shared/dto/vcs'
import { useRequest } from '../../../../composables/use-request'
import { projectsApi } from '../../projects-api'

const url = defineModel<string>({ required: true })
const { t } = useI18n()
const { run } = useRequest()
const repos = ref<GithubRepoView[]>([])
const loading = ref(false)

/** 空字符串表示未选择；交给选择框时用 null，避免被当成一个值显示。 */
const value = computed({
  get: () => url.value || null,
  set: (next: string | null) => (url.value = next ?? '')
})
const options = computed<SelectOption[]>(() =>
  repos.value.map((r) => ({ label: r.fullName, value: r.cloneUrl, repo: r }))
)

/** 已选值也会经过这里，那时选项里可能没有 repo（例如列表还没读到），只显示文字。 */
function renderLabel(option: SelectOption) {
  const repo = option['repo'] as GithubRepoView | undefined
  if (!repo) return String(option.label ?? option.value ?? '')
  return h('div', { class: 'repo' }, [
    h('div', { class: 'repo__name' }, [
      h('span', repo.fullName),
      repo.private
        ? h(NTag, { size: 'tiny', bordered: false }, () => t('projects.create.github.private'))
        : null
    ]),
    repo.description ? h('div', { class: 'repo__desc' }, repo.description) : null
  ])
}

async function load(): Promise<void> {
  loading.value = true
  try {
    repos.value = (await run(projectsApi.githubRepos)) ?? []
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<template>
  <NSelect
    v-model:value="value"
    class="picker"
    filterable
    :options="options"
    :loading="loading"
    :render-label="renderLabel"
    :placeholder="t('projects.create.github.placeholder')"
  />
</template>

<style scoped>
/* 选择框里只显示仓库名（owner/name）：说明与“私有”标记只在下拉列表中出现 */
.picker :deep(.n-base-selection .repo) {
  display: block;
  padding: 0;
}

.picker :deep(.n-base-selection .repo__desc),
.picker :deep(.n-base-selection .n-tag) {
  display: none;
}

:global(.repo) {
  display: grid;
  gap: 2px;
  padding: 4px 0;
  min-width: 0;
}

:global(.repo__name) {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
}

:global(.repo__desc) {
  overflow: hidden;
  color: var(--nw-text-3);
  font-size: 12px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
