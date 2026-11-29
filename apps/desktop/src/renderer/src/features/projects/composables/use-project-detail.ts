import { isOk, type Result } from '@workbench/shared'
import { ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { ProjectDetail } from '../../../../../shared/dto/projects'
import { useLoader, useRequest } from '../../../composables/use-request'
import { projectsApi, type GithubRepoInput } from '../projects-api'

export type DetailAction = 'init' | 'commit' | 'push' | 'publish' | 'bind' | 'unbind'

/** 创建静默刷新函数：不更新 openedAt，且只采纳最后一次请求的结果。 */
function createRefresher(id: Ref<string>, data: Ref<ProjectDetail | null>): () => Promise<void> {
  let token = 0
  return async () => {
    if (!id.value) return
    const mine = ++token
    const res = await projectsApi.peek(id.value)
    if (mine === token && isOk(res)) data.value = res.value
  }
}

/** 项目详情：读取、Git 操作与平台绑定；操作成功后用返回的详情替换当前数据。 */
export function useProjectDetail(id: Ref<string>) {
  const { run } = useRequest()
  const { t } = useI18n()
  const loader = useLoader(() => projectsApi.get(id.value))
  const busy = ref<DetailAction | null>(null)
  const refresh = createRefresher(id, loader.data)

  async function apply(
    action: DetailAction,
    call: () => Promise<Result<ProjectDetail>>,
    key: string
  ): Promise<boolean> {
    busy.value = action
    try {
      const next = await run(call, t(key))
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
    refresh,
    busy,
    gitInit: () =>
      apply('init', () => projectsApi.gitInit(id.value), 'projects.detail.git.initDone'),
    commit: (message: string) =>
      apply(
        'commit',
        () => projectsApi.gitCommit(id.value, message),
        'projects.detail.commit.done'
      ),
    push: () => apply('push', () => projectsApi.gitPush(id.value), 'projects.detail.git.pushed'),
    publish: (repo: GithubRepoInput) =>
      apply(
        'publish',
        () => projectsApi.githubPublish(id.value, repo),
        'projects.detail.publish.done'
      ),
    bind: (componentId: string) =>
      apply(
        'bind',
        () => projectsApi.bind(id.value, componentId),
        'projects.detail.bindings.bound'
      ),
    unbind: (componentId: string) =>
      apply(
        'unbind',
        () => projectsApi.unbind(id.value, componentId),
        'projects.detail.bindings.unbound'
      )
  }
}
