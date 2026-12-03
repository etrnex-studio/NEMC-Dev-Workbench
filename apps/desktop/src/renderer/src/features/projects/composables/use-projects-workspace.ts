import { ref, type Ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import type {
  MissingRelationView,
  ProjectCard,
  ProjectRelationView
} from '../../../../../shared/dto/projects'
import type { TestSaveView } from '../../../../../shared/dto/testing'
import { useRequest } from '../../../composables/use-request'
import type { CardMenuAction } from '../components/ProjectGridCard.vue'
import { exportFormatOf } from '../project-menu'
import { projectsApi } from '../projects-api'
import { relaunchInput } from '../../../../../shared/test-save'
import type { PlatformMap } from '../project-platform'
import { useProjectActions } from './use-project-actions'
import type { Workspace } from './use-workspace'

interface WorkspaceInput {
  readonly cards: Ref<readonly ProjectCard[]>
  readonly platform: Ref<PlatformMap>
  readonly relations: Ref<readonly ProjectRelationView[]>
  readonly missing: Ref<readonly MissingRelationView[]>
  readonly editorAvailable: Ref<boolean>
  readonly reload: () => Promise<unknown>
  readonly bind: (project: ProjectCard) => void
  readonly showGraph: () => void
}

/** 进入测试存档与绑定平台组件：各自记录进行中的状态，绑定成功后重新读取项目列表。 */
function sessionActions(input: {
  launching: Ref<string | null>
  binding: Ref<boolean>
  reload: () => Promise<unknown>
}) {
  const { t } = useI18n()
  const { run } = useRequest()
  const { launching, binding } = input

  async function enter(s: TestSaveView): Promise<void> {
    launching.value = s.id
    try {
      await run(() => projectsApi.testingLaunch(relaunchInput(s)), t('projects.testing.launched'))
    } finally {
      launching.value = null
    }
  }

  async function bindTo(projectId: string, componentId: string): Promise<boolean> {
    binding.value = true
    try {
      const done = await run(
        () => projectsApi.bind(projectId, componentId),
        t('projects.detail.bindings.bound')
      )
      if (done) await input.reload()
      return done !== undefined
    } finally {
      binding.value = false
    }
  }

  return { enter, bindTo }
}

/** 项目页的共享操作：打开、更多菜单、发布、绑定与进入测试存档。 */
export function useProjectsWorkspace(input: WorkspaceInput) {
  const router = useRouter()
  const actions = useProjectActions(input.reload)
  const launching = ref<string | null>(null)
  const binding = ref(false)

  const toProject = (p: ProjectCard, tab?: string) =>
    void router.push({ name: 'projectDetail', params: { id: p.id }, query: tab ? { tab } : {} })

  async function act(p: ProjectCard, action: CardMenuAction): Promise<void> {
    if (action === 'open') toProject(p)
    else if (action === 'test') toProject(p, 'testing')
    else if (action === 'openFolder') actions.openFolder(p.id)
    else if (action === 'openEditor') actions.openEditor(p.id)
    else if (action === 'remove') {
      if (await actions.remove(p)) await input.reload()
    } else {
      const format = exportFormatOf(action)
      if (format) await actions.exportProject(p.id, format)
    }
  }

  const { enter, bindTo } = sessionActions({ launching, binding, reload: input.reload })

  const workspace: Workspace & { binding: Ref<boolean>; bindTo: typeof bindTo } = {
    cards: input.cards,
    platform: input.platform,
    relations: input.relations,
    missing: input.missing,
    editorAvailable: input.editorAvailable,
    launching,
    binding,
    byId: (id) => input.cards.value.find((p) => p.id === id),
    act: (p, action) => void act(p, action),
    fix: (p, kind) => void (kind === 'relocate' ? actions.relocate(p.id) : actions.repair(p.id)),
    bind: input.bind,
    bindTo,
    publish: (componentId) =>
      void router.push({ name: 'listingEdit', params: { id: componentId } }),
    openStudioEditor: (p) => actions.openStudioEditor(p.id),
    showGraph: input.showGraph,
    enter,
    reload: () => void input.reload()
  }
  return workspace
}
