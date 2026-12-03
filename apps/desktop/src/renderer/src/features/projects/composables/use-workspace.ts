import { inject, type InjectionKey, type Ref } from 'vue'
import type {
  MissingRelationView,
  ProjectCard,
  ProjectRelationView
} from '../../../../../shared/dto/projects'
import type { TestSaveView } from '../../../../../shared/dto/testing'
import type { CardMenuAction } from '../components/ProjectGridCard.vue'
import type { HealthFix } from '../labels'
import type { PlatformMap } from '../project-platform'

/** 项目页与右侧面板共享的数据和操作（由 ProjectsView 提供）。 */
export interface Workspace {
  readonly cards: Ref<readonly ProjectCard[]>
  readonly platform: Ref<PlatformMap>
  readonly relations: Ref<readonly ProjectRelationView[]>
  /** 记录在 .mcwb 中、但本机没有登记的前置。 */
  readonly missing: Ref<readonly MissingRelationView[]>
  readonly editorAvailable: Ref<boolean>
  /** 进入测试存档时正在启动的会话 ID。 */
  readonly launching: Ref<string | null>
  byId(id: string): ProjectCard | undefined
  act(project: ProjectCard, action: CardMenuAction): void
  /** 目录异常时的处理：重新定位、重新写入标记或按目录中的项目更新登记。 */
  fix(project: ProjectCard, kind: HealthFix): void
  bind(project: ProjectCard): void
  publish(componentId: string): void
  openStudioEditor(project: ProjectCard): void
  showGraph(): void
  enter(save: TestSaveView): Promise<void>
  /** 修改了项目（例如封面）之后重新读取列表。 */
  reload(): void
}

export const WORKSPACE: InjectionKey<Workspace> = Symbol('projects-workspace')

export function useWorkspace(): Workspace {
  const workspace = inject(WORKSPACE)
  if (!workspace) throw new Error('项目页的面板只能在项目页中使用')
  return workspace
}
