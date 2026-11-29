import { computed, onBeforeUnmount, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { DevPacksOverview } from '../../../../../shared/dto/devpacks'
import type { ProjectsOverview } from '../../../../../shared/dto/projects'
import type {
  TestingOverview,
  TestIsolation,
  TestReloadKind,
  TestSaveView,
  TestWorldOptions
} from '../../../../../shared/dto/testing'
import { relaunchInput } from '../../../../../shared/test-save'
import { useConfirm } from '../../../composables/use-confirm'
import { useRequest } from '../../../composables/use-request'
import { subscribe } from '../../../ipc/client'
import { projectsApi } from '../projects-api'

export interface TestForm {
  name: string
  isolation: TestIsolation
  options: TestWorldOptions
  resetWorld: boolean
  extraProjectIds: string[]
  devpackPath: string | null
}

/** 从已有测试存档还原表单状态，供开发测试左栏编辑与测试存档页弹窗共用。 */
export function formFromSave(save: TestSaveView): TestForm {
  return {
    name: save.name,
    isolation: save.isolation,
    options: { ...save.options },
    resetWorld: save.resetWorld,
    extraProjectIds: [...save.extraProjectIds],
    devpackPath: save.devpackPath
  }
}

interface ActionContext {
  readonly projectId: Ref<string | null>
  readonly busy: Ref<string | null>
  readonly refresh: () => Promise<void>
}

/** 处理某个存档期间 busy 记着它，结束后刷新总览。 */
function tracker(busy: Ref<string | null>, refresh: () => Promise<void>) {
  return async <T>(id: string, act: () => Promise<T>): Promise<T> => {
    busy.value = id
    try {
      return await act()
    } finally {
      busy.value = null
      await refresh()
    }
  }
}

/** 仅创建、编辑保存与保存并启动：busy 记为 save 或 new。 */
function saveActions({ projectId, busy, refresh }: ActionContext) {
  const { run } = useRequest()
  const { t } = useI18n()
  const track = tracker(busy, refresh)

  const createOnly = async (form: TestForm): Promise<boolean> => {
    const saved = await track('save', () =>
      run(
        () => projectsApi.testingSave({ projectId: projectId.value ?? '', saveId: null, ...form }),
        t('projects.testing.created')
      )
    )
    return saved !== undefined
  }
  const saveEdit = (targetProjectId: string, saveId: string, form: TestForm) =>
    track('save', () =>
      run(
        () => projectsApi.testingSave({ projectId: targetProjectId, saveId, ...form }),
        t('projects.testing.saved')
      )
    )
  const saveAndLaunch = async (
    targetProjectId: string,
    saveId: string,
    form: TestForm
  ): Promise<boolean> => {
    const launched = await track('new', async () => {
      const saved = await run(() =>
        projectsApi.testingSave({ projectId: targetProjectId, saveId, ...form })
      )
      if (!saved) return undefined
      return run(
        () => projectsApi.testingLaunch(relaunchInput(saved)),
        t('projects.testing.launched')
      )
    })
    return launched !== undefined
  }
  return { createOnly, saveEdit, saveAndLaunch }
}

/** 启动、停止、重载与删除：busy 记录正在处理的存档（新建时为 new）。 */
function testingActions({ projectId, busy, refresh }: ActionContext) {
  const { run } = useRequest()
  const { t } = useI18n()
  const message = useMessage()
  const track = tracker(busy, refresh)

  const launch = (form: TestForm) =>
    track('new', () =>
      run(
        () =>
          projectsApi.testingLaunch({ projectId: projectId.value ?? '', saveId: null, ...form }),
        t('projects.testing.launched')
      )
    )
  const enter = (s: TestSaveView) =>
    track(s.id, () =>
      run(() => projectsApi.testingLaunch(relaunchInput(s)), t('projects.testing.launched'))
    )
  const stop = (s: TestSaveView) => track(s.id, () => run(() => projectsApi.testingStop(s.id)))

  async function reload(s: TestSaveView, kind: TestReloadKind): Promise<void> {
    const outcome = await track(s.id, () => run(() => projectsApi.testingReload(s.id, kind)))
    if (!outcome) return
    if (outcome.ok) message.success(t(`projects.testing.reloaded.${kind}`))
    else message.error(t('projects.testing.reloadFailed'), { duration: 6000 })
  }

  async function remove(s: TestSaveView): Promise<boolean> {
    const done = await track(s.id, () =>
      run(() => projectsApi.testingRemove(s.id), t('projects.testing.removed'))
    )
    return done !== undefined
  }

  return { ...saveActions({ projectId, busy, refresh }), launch, enter, stop, reload, remove }
}

/** 快照、复制与写回项目：游戏没在运行时做；恢复与写回会替换世界，先确认。 */
function snapshotActions({ busy, refresh }: Omit<ActionContext, 'projectId'>) {
  const { run } = useRequest()
  const { t } = useI18n()
  const confirm = useConfirm()
  const track = tracker(busy, refresh)

  return {
    snapshot: (s: TestSaveView) =>
      track(s.id, () =>
        run(() => projectsApi.testingSnapshot(s.id), t('projects.testing.snapshotted'))
      ),
    copy: (s: TestSaveView) =>
      track(s.id, () =>
        run(
          () => projectsApi.testingCopy(s.id, t('projects.testing.copySuffix')),
          t('projects.testing.copied')
        )
      ),
    async restore(s: TestSaveView, snapshotId: string): Promise<void> {
      const yes = await confirm({
        title: t('projects.testing.restoreTitle'),
        content: t('projects.testing.restoreContent', { name: s.name }),
        positiveText: t('projects.testing.restore')
      })
      if (!yes) return
      await track(s.id, () =>
        run(() => projectsApi.testingRestore(s.id, snapshotId), t('projects.testing.restored'))
      )
    },
    /** 把测试世界写回项目的世界目录；返回是否写回。 */
    async writeBack(s: TestSaveView): Promise<boolean> {
      const yes = await confirm({
        title: t('projects.testing.writeBack'),
        content: t('projects.testing.writeBackContent', { name: s.name }),
        positiveText: t('projects.testing.writeBackConfirm')
      })
      if (!yes) return false
      const done = await track(s.id, () =>
        run(() => projectsApi.testingWriteBack(s.id), t('projects.testing.writtenBack'))
      )
      return done !== undefined
    }
  }
}

/**
 * 开发测试：测试存档、可用的开发包与可一起装载的项目；启动、创建、编辑、停止、重载、删除与打开日志。
 * projectId 为 null 时列出全部存档（测试存档页）。主进程在状态变化时推送 testing:changed。
 */
export function useTesting(projectId: Ref<string | null>) {
  const { run } = useRequest()
  const { t } = useI18n()
  const overview = ref<TestingOverview | null>(null)
  const devpacks = ref<DevPacksOverview | null>(null)
  const projects = ref<ProjectsOverview | null>(null)
  const loading = ref(false)
  const busy = ref<string | null>(null)

  async function refresh(): Promise<void> {
    const next = await run(() => projectsApi.testingOverview(projectId.value))
    if (next) overview.value = next
  }

  async function load(): Promise<void> {
    loading.value = true
    try {
      const [, packs, list] = await Promise.all([
        refresh(),
        run(projectsApi.devpacks),
        run(projectsApi.overview)
      ])
      devpacks.value = packs ?? null
      projects.value = list ?? null
    } finally {
      loading.value = false
    }
  }

  const off = subscribe('testing:changed', (e) => {
    if (projectId.value === null || e.projectId === projectId.value) void refresh()
  })
  onBeforeUnmount(off)

  /** 可以一起装载的其他项目：状态正常、有包。 */
  const companions = computed(
    () =>
      projects.value?.projects.filter(
        (p) => p.id !== projectId.value && p.health === 'ok' && p.packCount > 0
      ) ?? []
  )

  return {
    overview,
    devpacks,
    projects,
    companions,
    loading,
    busy,
    load,
    ...testingActions({ projectId, busy, refresh }),
    ...snapshotActions({ busy, refresh }),
    openWorld: (s: TestSaveView) => void run(() => projectsApi.testingOpenWorld(s.id)),
    /** 把 ModPC 调试器的附加配置写入项目的 .vscode/launch.json。 */
    writeDebugConfig: () =>
      void run(
        () => projectsApi.testingDebugConfig(projectId.value ?? ''),
        t('projects.testing.debuggerWritten')
      ),
    /** 打开日志窗口并切到这个存档最近一次运行。 */
    openLogs: (s: TestSaveView) =>
      void run(() => projectsApi.logsOpenWindow(s.instance?.id ?? null))
  }
}
