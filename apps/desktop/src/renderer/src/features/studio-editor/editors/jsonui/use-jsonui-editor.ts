/** JSON UI 编辑器状态与命令组合式函数：场景渲染、节点选中联动、快捷键缩放与撤销重做。 */
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Result } from '@workbench/shared'
import type {
  InspectedSourceNode,
  JsonUiEditableNode,
  JsonUiSceneNode,
  JsonUiSceneView
} from '../../../../../../shared/dto/studio-editor'
import { useRequest } from '../../../../composables/use-request'
import { studioEditorApi, type RenderParams } from '../../studio-editor-api'
import { resolveUiViewport, type GuiScaleModifier, type ViewportPreset } from './canvas'
import {
  createClipboardApi,
  createMutationRunner,
  createZoomApi,
  dispatchEditorShortcut,
  type ShortcutHandlers
} from './jsonui-shortcuts'
import { buildScenePathMap, findNearestEditable, indexEditableTree } from './tree'

interface StateRefs {
  readonly tabId: Ref<string>
  readonly projectId: Ref<string | null>
  readonly activeFilePath: Ref<string | null>
  readonly scene: Ref<JsonUiSceneView | null>
  readonly loading: Ref<boolean>
  readonly selectedPath: Ref<string | null>
  readonly unlockedSource: Ref<InspectedSourceNode | null>
  readonly viewport: Ref<ViewportPreset>
  readonly guiScaleModifier: Ref<GuiScaleModifier>
  readonly phoneBezel: Ref<boolean>
  readonly selectedRef: Ref<string>
  readonly scenario: Ref<string>
  readonly highlightedPaths: Ref<readonly string[]>
  lastAppliedRef: string
  lastAppliedScenario: string
  initializedSelection: boolean
  renderSeq: number
}

function buildRenderQuery(s: StateRefs): RenderParams {
  const vp = resolveUiViewport(s.viewport.value, s.guiScaleModifier.value)
  const useSafezone = vp.preset.isMobile && s.phoneBezel.value
  const preset = vp.preset.isMobile ? (useSafezone ? 'mobile_safezone' : 'mobile') : 'desktop'
  return {
    tabId: s.tabId.value,
    width: vp.uiWidth,
    height: vp.uiHeight,
    preset,
    ...(useSafezone ? { safezoneInsets: [vp.safeInsetX, vp.safeInsetBottom] as const } : {}),
    ...(s.selectedRef.value ? { ref: s.selectedRef.value } : {}),
    ...(s.scenario.value ? { scenario: s.scenario.value } : {})
  }
}

function syncSceneSelection(s: StateRefs, next: JsonUiSceneView, syncSelection: boolean): void {
  if (!syncSelection && s.initializedSelection) return
  if (next.selectedPath) {
    s.selectedPath.value = next.selectedPath
    return
  }
  if (!s.initializedSelection && !s.selectedPath.value && next.tree[0]) {
    s.selectedPath.value = next.tree[0].path
  }
}

function applySceneToState(
  s: StateRefs,
  next: JsonUiSceneView | undefined,
  opts?: { readonly seq?: number; readonly tabId?: string; readonly syncSelection?: boolean }
): void {
  if (!next) return
  if (opts?.seq !== undefined && opts.seq !== s.renderSeq) return
  if (opts?.tabId !== undefined && opts.tabId !== s.tabId.value) return
  s.scene.value = next
  if (s.selectedRef.value !== next.ref) {
    s.lastAppliedRef = next.ref
    s.selectedRef.value = next.ref
  }
  syncSceneSelection(s, next, Boolean(opts?.syncSelection))
  s.initializedSelection = true
}

function createSourceCommands(
  s: StateRefs,
  run: ReturnType<typeof useRequest>['run'],
  t: ReturnType<typeof useI18n>['t']
) {
  const refreshUnlocked = async (filePath: string, nodePath: string): Promise<void> => {
    const projectId = s.projectId.value
    const tabId = s.tabId.value
    const selPath = s.selectedPath.value
    if (!projectId) return
    const info = await run(() =>
      studioEditorApi.inspectSourceNode({ projectId, filePath, nodePath })
    )
    if (info && s.tabId.value === tabId && s.selectedPath.value === selPath) {
      s.unlockedSource.value = info
    }
  }
  return {
    refreshUnlocked,
    unlockSource: (filePath: string, nodePath: string) => refreshUnlocked(filePath, nodePath),
    exitUnlockedSource: () => {
      s.unlockedSource.value = null
    },
    async saveUnlockedSource(): Promise<void> {
      const cur = s.unlockedSource.value
      const projectId = s.projectId.value
      const tabId = s.tabId.value
      if (!cur || !projectId) return
      const res = await run(
        () => studioEditorApi.saveSourceFile(projectId, cur.filePath),
        t('studioEditor.inspector.inlineEditSaved')
      )
      if (res && s.tabId.value === tabId && s.unlockedSource.value?.filePath === cur.filePath) {
        s.unlockedSource.value = { ...s.unlockedSource.value, dirty: false }
      }
    }
  }
}

async function saveSessionCmd(
  s: StateRefs,
  run: ReturnType<typeof useRequest>['run'],
  savedMsg: string
): Promise<void> {
  const tabId = s.tabId.value
  if (!tabId) return
  const res = await run(() => studioEditorApi.saveSession(tabId), savedMsg)
  if (!res || s.tabId.value !== tabId) return
  if (s.scene.value) {
    s.scene.value = { ...s.scene.value, dirty: false, externalChanged: false }
  }
  if (s.unlockedSource.value) {
    s.unlockedSource.value = { ...s.unlockedSource.value, dirty: false }
  }
}

function createEditorCommands(s: StateRefs) {
  const { t } = useI18n()
  const { run } = useRequest()
  const srcCmds = createSourceCommands(s, run, t)
  const runScene = async (call: () => Promise<Result<JsonUiSceneView>>, syncSelection = true) => {
    const seq = ++s.renderSeq
    applySceneToState(s, await run(call), { seq, tabId: s.tabId.value, syncSelection })
  }
  const mutationRunner = createMutationRunner(
    async (item) => {
      await runScene(() =>
        studioEditorApi.mutateJsonUi({
          ...buildRenderQuery(s),
          mutation: item.mutation,
          ...(item.targetFile ? { targetFile: item.targetFile } : {})
        })
      )
      if (item.targetFile && s.unlockedSource.value?.filePath === item.targetFile) {
        await srcCmds.refreshUnlocked(item.targetFile, s.unlockedSource.value.node.path)
      }
    },
    () => s.tabId.value
  )
  return {
    async refresh(): Promise<void> {
      const tabId = s.tabId.value
      if (!tabId) return
      const seq = ++s.renderSeq
      s.loading.value = true
      try {
        applySceneToState(s, await run(() => studioEditorApi.renderJsonUi(buildRenderQuery(s))), {
          seq,
          tabId,
          syncSelection: false
        })
      } finally {
        if (seq === s.renderSeq) s.loading.value = false
      }
    },
    mutate: mutationRunner.enqueue,
    clearMutations: mutationRunner.clear,
    ...srcCmds,
    undo: async () => {
      if (s.scene.value?.canUndo) await runScene(() => studioEditorApi.undo(buildRenderQuery(s)))
    },
    redo: async () => {
      if (s.scene.value?.canRedo) await runScene(() => studioEditorApi.redo(buildRenderQuery(s)))
    },
    save: () => saveSessionCmd(s, run, t('studioEditor.toolbar.saved')),
    reload: () => runScene(() => studioEditorApi.reloadSession(buildRenderQuery(s))),
    renderQuery: () => buildRenderQuery(s)
  }
}

function bindEditorSubscriptions(
  s: StateRefs,
  refresh: () => Promise<void>,
  onKeyDown: (e: KeyboardEvent) => void
): void {
  let unsubExternal: (() => void) | null = null
  let unsubScene: (() => void) | null = null
  let highlightTimer: ReturnType<typeof setTimeout> | null = null
  onMounted(() => {
    window.addEventListener('keydown', onKeyDown)
    unsubExternal = studioEditorApi.onExternalChange((e) => {
      if (e.tabId === s.tabId.value && s.scene.value) {
        s.scene.value = { ...s.scene.value, externalChanged: true }
      }
    })
    unsubScene = studioEditorApi.onSceneChanged((e) => {
      if (e.tabId !== s.tabId.value) return
      if (e.reason === 'draft' || e.reason === 'draft_discarded') {
        if (s.scene.value) s.scene.value = { ...s.scene.value, hasDraft: e.reason === 'draft' }
        return
      }
      if (e.selectedPath) s.selectedPath.value = e.selectedPath
      s.highlightedPaths.value = e.highlightPaths
      if (highlightTimer) clearTimeout(highlightTimer)
      highlightTimer = setTimeout(() => {
        s.highlightedPaths.value = []
        highlightTimer = null
      }, 1800)
      void refresh()
    })
  })
  onBeforeUnmount(() => {
    window.removeEventListener('keydown', onKeyDown)
    unsubExternal?.()
    unsubScene?.()
    if (highlightTimer) clearTimeout(highlightTimer)
  })
}

function bindEditorEffects(
  s: StateRefs,
  cmds: ReturnType<typeof createEditorCommands>,
  shortcuts: ShortcutHandlers
): void {
  watch(
    s.tabId,
    () => {
      cmds.clearMutations()
      s.scene.value = null
      s.unlockedSource.value = null
      s.highlightedPaths.value = []
      s.selectedPath.value = null
      s.initializedSelection = false
      s.lastAppliedRef = ''
      s.lastAppliedScenario = ''
      s.selectedRef.value = ''
      s.scenario.value = ''
      void cmds.refresh()
    },
    { immediate: true }
  )
  watch(
    [s.viewport, s.guiScaleModifier, s.phoneBezel, s.selectedRef, s.scenario],
    ([vp, mod, bezel, refVal, scenVal], [pVp, pMod, pBezel]) => {
      const viewUnchanged = vp === pVp && mod === pMod && bezel === pBezel
      if (viewUnchanged && refVal === s.lastAppliedRef && scenVal === s.lastAppliedScenario) return
      s.lastAppliedRef = refVal
      s.lastAppliedScenario = scenVal
      void cmds.refresh()
    }
  )
  bindEditorSubscriptions(s, cmds.refresh, (e) => dispatchEditorShortcut(e, shortcuts))
}

function createEditorState(
  tabId: Ref<string>,
  projectId: Ref<string | null>,
  activeFilePath: Ref<string | null>
): StateRefs {
  return {
    tabId,
    projectId,
    activeFilePath,
    scene: shallowRef<JsonUiSceneView | null>(null),
    loading: ref(false),
    selectedPath: ref<string | null>(null),
    unlockedSource: shallowRef<InspectedSourceNode | null>(null),
    viewport: ref<ViewportPreset>('desktop_1080p'),
    guiScaleModifier: ref<GuiScaleModifier>(0),
    phoneBezel: ref(true),
    selectedRef: ref<string>(''),
    scenario: ref<string>(''),
    highlightedPaths: ref<readonly string[]>([]),
    lastAppliedRef: '',
    lastAppliedScenario: '',
    initializedSelection: false,
    renderSeq: 0
  }
}

function createSelectionApi(
  s: StateRefs,
  zoomState: { readonly fitScale: Ref<number>; readonly userZoom: Ref<number> }
) {
  const editableByPath = computed(() => {
    const map = new Map<string, JsonUiEditableNode>()
    indexEditableTree(s.scene.value?.tree ?? [], map)
    return map
  })
  const sceneToEditablePath = computed(() =>
    buildScenePathMap(editableByPath.value, s.scene.value?.nodes ?? [], s.activeFilePath.value)
  )
  const editablePaths = computed<ReadonlySet<string>>(
    () => new Set(sceneToEditablePath.value.keys())
  )
  const selectedSceneNode = computed<JsonUiSceneNode | null>(
    () => s.scene.value?.nodes.find((n) => n.path === s.selectedPath.value) ?? null
  )
  const selectedEditable = computed<JsonUiEditableNode | null>(() => {
    const sel = s.selectedPath.value
    if (!sel) return null
    const node = editableByPath.value.get(sceneToEditablePath.value.get(sel) ?? sel)
    if (!node) return null
    const sn = selectedSceneNode.value
    return node.props['type'] === undefined && sn ? { ...node, type: sn.type } : node
  })
  const nearestEditable = computed(() =>
    findNearestEditable(editableByPath.value, sceneToEditablePath.value, s.selectedPath.value)
  )
  const hasTopLevelScreen = computed(() =>
    (s.scene.value?.tree ?? []).some((n) => n.type === 'screen')
  )
  const addTargetPath = computed(
    () => nearestEditable.value?.path ?? s.scene.value?.tree[0]?.path ?? '/'
  )
  const selectFromTree = (path: string | null): void => {
    s.selectedPath.value = path
    if (!path) return
    const rootSeg = path.split('/').filter(Boolean)[0]
    const matchedRef = rootSeg
      ? s.scene.value?.refs.find((r) => r.split('.').at(-1) === rootSeg)
      : undefined
    if (matchedRef && matchedRef !== s.selectedRef.value) s.selectedRef.value = matchedRef
  }
  return {
    editableByPath,
    editablePaths,
    hasTopLevelScreen,
    resolveTargetPath: (scenePath: string): string =>
      sceneToEditablePath.value.get(scenePath) ?? scenePath,
    selectedEditable,
    nearestEditable,
    addTargetPath,
    selectedSceneNode,
    ...createZoomApi(zoomState),
    selectFromTree
  }
}

export function useJsonUiEditor(
  tabId: Ref<string>,
  projectId: Ref<string | null>,
  activeFilePath: Ref<string | null>
) {
  const s = createEditorState(tabId, projectId, activeFilePath)
  const hoveredPath = ref<string | null>(null)
  const fitScale = ref(1)
  const userZoom = ref(1)
  const showAnchors = ref(true)
  const cmds = createEditorCommands(s)
  const sel = createSelectionApi(s, { fitScale, userZoom })
  const uiViewport = computed(() => resolveUiViewport(s.viewport.value, s.guiScaleModifier.value))
  const clip = createClipboardApi(sel, (m) => cmds.mutate(m))
  watch([s.viewport, s.guiScaleModifier], () => {
    userZoom.value = 1
  })
  watch(s.selectedPath, () => {
    s.unlockedSource.value = null
  })
  bindEditorEffects(s, cmds, {
    selectedEditablePath: () => sel.selectedEditable.value?.path ?? null,
    save: cmds.save,
    undo: cmds.undo,
    redo: cmds.redo,
    copy: () => clip.copyNode(),
    cut: () => clip.cutNode(),
    paste: () => clip.pasteNode(),
    stepZoom: sel.stepZoom,
    resetZoom: sel.resetZoom,
    mutate: (m) => cmds.mutate(m)
  })
  return {
    scene: s.scene,
    loading: s.loading,
    selectedPath: s.selectedPath,
    highlightedPaths: s.highlightedPaths,
    unlockedSource: s.unlockedSource,
    hoveredPath,
    viewport: s.viewport,
    guiScaleModifier: s.guiScaleModifier,
    uiViewport,
    phoneBezel: s.phoneBezel,
    selectedRef: s.selectedRef,
    scenario: s.scenario,
    userZoom,
    showAnchors,
    ...clip,
    ...cmds,
    ...sel
  }
}
