import { ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Result } from '@workbench/shared'
import type { ProjectDetail } from '../../../../../shared/dto/projects'
import { useLoader, useRequest } from '../../../composables/use-request'
import { projectsApi, type GithubRepoInput } from '../projects-api'

export type DetailAction = 'init' | 'commit' | 'push' | 'publish' | 'bind' | 'unbind'

/** 项目详情：读取、Git 操作与平台绑定；操作成功后用返回的详情替换当前数据。 */
export function useProjectDetail(id: Ref<string>) {
  const { run } = useRequest()
  const { t } = useI18n()
  const loader = useLoader(() => projectsApi.get(id.value))
  const busy = ref<DetailAction | null>(null)

  async function apply(
    action: DetailAction,
    call: () => Promise<Result<ProjectDetail>>,
    success: string
  ): Promise<boolean> {
    busy.value = action
    try {
      const next = await run(call, success)
      if (next) loader.data.value = next
      return next !== undefined
    } finally {
      busy.value = null
    }
  }

  return {
    data: loader.data,
    loading: loader.loading,
    load: loader.load,
    busy,
    gitInit: () =>
      apply('init', () => projectsApi.gitInit(id.value), t('projects.detail.git.initDone')),
    commit: (message: string) =>
      apply(
        'commit',
        () => projectsApi.gitCommit(id.value, message),
        t('projects.detail.commit.done')
      ),
    push: () => apply('push', () => projectsApi.gitPush(id.value), t('projects.detail.git.pushed')),
    publish: (repo: GithubRepoInput) =>
      apply(
        'publish',
        () => projectsApi.githubPublish(id.value, repo),
        t('projects.detail.publish.done')
      ),
    bind: (componentId: string) =>
      apply(
        'bind',
        () => projectsApi.bind(id.value, componentId),
        t('projects.detail.bindings.bound')
      ),
    unbind: (componentId: string) =>
      apply(
        'unbind',
        () => projectsApi.unbind(id.value, componentId),
        t('projects.detail.bindings.unbound')
      )
  }
}
