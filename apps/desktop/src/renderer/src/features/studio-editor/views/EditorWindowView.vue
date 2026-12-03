<script setup lang="ts">
/** 多编辑器独立窗口外壳：管理标签合页分页、编辑器域注册分发、未保存关闭弹窗与二级新建向导。 */
import { computed, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { editorChatId } from '../../../../../shared/dto/agent-chat'
import type {
  EditorCloseDecision,
  EditorTabSummary,
  EditorWindowState
} from '../../../../../shared/dto/studio-editor'
import { useConfirm } from '../../../composables/use-confirm'
import { useRequest } from '../../../composables/use-request'
import {
  AgentChatPanel,
  createWindowAgentAdapter,
  createWorkspaceAgentAdapter,
  type AgentChatPanelHandle,
  type EditorAgentAdapter,
  type EditorAgentAttachment
} from '../agent'
import type { CreateAssetTemplateItem } from '../components/create-asset-templates'
import EditorTabStrip from '../components/EditorTabStrip.vue'
import StudioAssetDrawer from '../components/StudioAssetDrawer.vue'
import StudioCloseConfirmDialog from '../components/StudioCloseConfirmDialog.vue'
import StudioCreateAssetDialog from '../components/StudioCreateAssetDialog.vue'
import { DockSplitter } from '../dock'
import { resolveEditorComponent } from '../editors'
import {
  STUDIO_PROJECT_FONTS_KEY,
  STUDIO_PROJECT_TEXTURES_KEY,
  useProjectFonts,
  useProjectTextures
} from '../editors/jsonui/rendering'
import { studioEditorApi } from '../studio-editor-api'

const AGENT_WIDTH_KEY = 'nw.studioEditor.agentWidth'
const DEFAULT_AGENT_WIDTH = 400
const MIN_AGENT_WIDTH = 300
const MAX_AGENT_WIDTH = 720

function loadAgentWidth(): number {
  try {
    const n = Number(localStorage.getItem(AGENT_WIDTH_KEY))
    if (Number.isFinite(n) && n >= MIN_AGENT_WIDTH && n <= MAX_AGENT_WIDTH) return n
  } catch {
    // 忽略存储异常
  }
  return DEFAULT_AGENT_WIDTH
}

const route = useRoute()
const { t } = useI18n()
const { run } = useRequest()
const confirm = useConfirm()

const windowId = computed(() => String(route.query['window'] ?? ''))
const state = shallowRef<EditorWindowState | null>(null)
const creating = ref(false)
const showCreateModal = ref(false)
const agentOpen = ref(false)
const agentMounted = ref(false)
const agentWidth = ref(loadAgentWidth())
const agentPanelRef = ref<AgentChatPanelHandle | null>(null)
const domainAdapter = shallowRef<EditorAgentAdapter | null>(null)
const windowProjectId = computed(() => state.value?.projectId ?? null)
provide(STUDIO_PROJECT_FONTS_KEY, useProjectFonts(windowProjectId))
provide(STUDIO_PROJECT_TEXTURES_KEY, useProjectTextures(windowProjectId))

function toggleAgent(): void {
  if (!agentOpen.value) agentMounted.value = true
  agentOpen.value = !agentOpen.value
}

function registerDomainAdapter(adapter: EditorAgentAdapter): void {
  domainAdapter.value = adapter
}

function unregisterDomainAdapter(adapter: EditorAgentAdapter): void {
  if (domainAdapter.value === adapter) domainAdapter.value = null
}

function onAgentResize(delta: number): void {
  const maxByViewport = Math.max(MIN_AGENT_WIDTH, Math.floor(window.innerWidth * 0.62))
  const upper = Math.min(MAX_AGENT_WIDTH, maxByViewport)
  const next = Math.min(upper, Math.max(MIN_AGENT_WIDTH, agentWidth.value - delta))
  agentWidth.value = next
  try {
    localStorage.setItem(AGENT_WIDTH_KEY, String(next))
  } catch {
    // 忽略存储异常
  }
}

function resetAgentWidth(): void {
  agentWidth.value = DEFAULT_AGENT_WIDTH
  try {
    localStorage.setItem(AGENT_WIDTH_KEY, String(DEFAULT_AGENT_WIDTH))
  } catch {
    // 忽略存储异常
  }
}

const workspaceAdapter = createWorkspaceAgentAdapter({
  projectId: () => state.value?.projectId ?? null,
  projectFiles: () => state.value?.projectFiles ?? [],
  onOpenFile: (fp) => void openFile(fp),
  onRevealFile: (fp) => void revealFile(fp)
})
const activeAgentAdapter = createWindowAgentAdapter({
  fallback: workspaceAdapter,
  active: () => domainAdapter.value,
  openTabs: () => state.value?.tabs ?? [],
  onActivateTab: async (tabId: string) => {
    if (state.value?.activeTabId === tabId) return true
    if (!state.value?.tabs.some((tab) => tab.tabId === tabId)) return false
    const res = await run(() => studioEditorApi.activateTab(windowId.value, tabId))
    if (!res) return false
    state.value = res
    return true
  }
})
const chatSessionId = computed(() => editorChatId(windowId.value))

let pendingAgentSend: { readonly att: EditorAgentAttachment; readonly draft?: string } | null = null
watch(agentPanelRef, (panel) => {
  if (!panel || !pendingAgentSend) return
  const next = pendingAgentSend
  pendingAgentSend = null
  panel.receiveAttachment(next.att, next.draft)
})

function handleSendToAgent(attachment: EditorAgentAttachment, draft?: string): void {
  if (!agentOpen.value) {
    agentMounted.value = true
    agentOpen.value = true
  }
  if (agentPanelRef.value) {
    agentPanelRef.value.receiveAttachment(attachment, draft)
  } else {
    pendingAgentSend = { att: attachment, draft }
  }
}

const closePrompt = ref<{
  readonly show: boolean
  readonly dirtyCount: number
  readonly busy: boolean
}>({
  show: false,
  dirtyCount: 0,
  busy: false
})

const activeTab = computed<EditorTabSummary | null>(() => {
  const id = state.value?.activeTabId
  return id ? (state.value?.tabs.find((tab) => tab.tabId === id) ?? null) : null
})
const activeEditorComponent = computed(() =>
  activeTab.value ? resolveEditorComponent(activeTab.value.kind) : null
)
const activeFilePath = computed(() => activeTab.value?.filePath ?? null)
const resolvedPackRoot = computed(
  () => state.value?.assets[0]?.packRoot ?? state.value?.defaultPackRoot ?? ''
)

async function loadState(): Promise<void> {
  if (!windowId.value) return
  const res = await run(() => studioEditorApi.windowState(windowId.value))
  if (res) state.value = res
}

async function activateTab(tabId: string | null): Promise<void> {
  const res = await run(() => studioEditorApi.activateTab(windowId.value, tabId))
  if (res) state.value = res
}

async function closeTab(tab: EditorTabSummary): Promise<void> {
  if (tab.dirty) {
    const ok = await confirm({
      title: t('studioEditor.tabs.dirtyCloseTitle'),
      content: t('studioEditor.tabs.dirtyCloseContent', { name: tab.title }),
      positiveText: t('studioEditor.tabs.discardClose')
    })
    if (!ok) return
  }
  const res = await run(() => studioEditorApi.closeTab(windowId.value, tab.tabId, true))
  if (res) state.value = res
}

async function detachTab(tabId: string): Promise<void> {
  await run(() => studioEditorApi.detachTab(windowId.value, tabId))
}

async function mergeTab(tabId: string, toWindowId: string): Promise<void> {
  await run(() => studioEditorApi.mergeTab(windowId.value, toWindowId, tabId))
}

async function openFile(filePath: string, initialSelectedPath?: string): Promise<void> {
  const projectId = state.value?.projectId
  if (!projectId) return
  await run(() =>
    studioEditorApi.openFile({
      windowId: windowId.value,
      projectId,
      filePath,
      ...(initialSelectedPath ? { initialSelectedPath } : {})
    })
  )
}

async function revealFile(filePath: string): Promise<void> {
  const projectId = state.value?.projectId
  if (!projectId) return
  await run(() => studioEditorApi.revealFile(projectId, filePath))
}

async function openExternal(filePath: string): Promise<void> {
  const projectId = state.value?.projectId
  if (!projectId) return
  await run(() => studioEditorApi.openExternal(projectId, filePath))
}

async function handleCloseDecision(action: EditorCloseDecision | 'cancel'): Promise<void> {
  if (action === 'cancel') {
    closePrompt.value = { show: false, dirtyCount: 0, busy: false }
    return
  }
  closePrompt.value = { ...closePrompt.value, busy: true }
  try {
    await run(() => studioEditorApi.confirmCloseWindow(windowId.value, action))
  } finally {
    closePrompt.value = { show: false, dirtyCount: 0, busy: false }
  }
}

async function handleCreateAsset(payload: {
  readonly template: CreateAssetTemplateItem
  readonly fileName: string
  readonly namespace: string
}): Promise<void> {
  const projectId = state.value?.projectId
  if (!projectId) return
  creating.value = true
  try {
    if (payload.template.isUi) {
      if (!resolvedPackRoot.value) return
      const res = await run(() =>
        studioEditorApi.createUiFile({
          windowId: windowId.value,
          projectId,
          packRoot: resolvedPackRoot.value,
          fileName: payload.fileName,
          namespace: payload.namespace,
          template: payload.template.uiTemplate
        })
      )
      if (res) showCreateModal.value = false
    } else if (payload.template.projectFileKind) {
      const kind = payload.template.projectFileKind
      const res = await run(() =>
        studioEditorApi.createProjectFile({
          projectId,
          kind,
          fileName: payload.fileName
        })
      )
      if (res) showCreateModal.value = false
    }
  } finally {
    creating.value = false
  }
}

let unsubWin: (() => void) | null = null
let unsubClose: (() => void) | null = null
onMounted(() => {
  void loadState()
  unsubWin = studioEditorApi.onWindowChanged((e) => {
    if (e.windowId === windowId.value) state.value = e.state
  })
  unsubClose = studioEditorApi.onCloseRequested((e) => {
    if (e.windowId === windowId.value) {
      closePrompt.value = { show: true, dirtyCount: e.dirtyCount, busy: false }
    }
  })
})
onBeforeUnmount(() => {
  unsubWin?.()
  unsubClose?.()
})
</script>

<template>
  <div class="editor-shell">
    <EditorTabStrip
      :tabs="state?.tabs ?? []"
      :active-tab-id="state?.activeTabId ?? null"
      :peers="state?.peers ?? []"
      :project-name="state?.projectName ?? null"
      :agent-open="agentOpen"
      @activate="activateTab"
      @create="showCreateModal = true"
      @close="closeTab"
      @detach="detachTab"
      @merge="mergeTab"
      @toggle-agent="toggleAgent"
    />

    <div class="editor-shell__body">
      <div class="editor-shell__main">
        <component
          :is="activeEditorComponent"
          v-if="activeTab && activeEditorComponent && state"
          :key="activeTab.tabId"
          :tab-id="activeTab.tabId"
          :project-id="state.projectId"
          :project-files="state.projectFiles"
          :active-file-path="activeFilePath"
          @open-file="openFile"
          @reveal-file="revealFile"
          @open-external="openExternal"
          @open-launcher="showCreateModal = true"
          @register-adapter="registerDomainAdapter"
          @unregister-adapter="unregisterDomainAdapter"
          @send-to-agent="handleSendToAgent"
        />
        <div v-else class="editor-shell__workspace">
          <StudioAssetDrawer
            workspace-mode
            :project-files="state?.projectFiles ?? []"
            :diagnostics="[]"
            :active-file-path="null"
            @open-file="openFile"
            @reveal-file="revealFile"
            @open-external="openExternal"
            @open-launcher="showCreateModal = true"
            @send-to-agent="handleSendToAgent"
          />
        </div>
      </div>

      <DockSplitter
        v-if="agentMounted"
        v-show="agentOpen"
        direction="vertical"
        @delta="onAgentResize"
        @dblclick="resetAgentWidth"
      />
      <Transition name="nw-side">
        <AgentChatPanel
          v-if="agentMounted"
          v-show="agentOpen"
          ref="agentPanelRef"
          :chat-id="chatSessionId"
          :adapter="activeAgentAdapter"
          :width="agentWidth"
          @close="agentOpen = false"
        />
      </Transition>
    </div>

    <StudioCreateAssetDialog
      v-model:show="showCreateModal"
      :busy="creating"
      :can-create-ui="Boolean(resolvedPackRoot)"
      @submit="handleCreateAsset"
    />

    <StudioCloseConfirmDialog
      :show="closePrompt.show"
      :dirty-count="closePrompt.dirtyCount"
      :busy="closePrompt.busy"
      @decide="handleCloseDecision"
    />
  </div>
</template>

<style scoped>
.editor-shell {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--nw-bg-panel);
  color: var(--nw-text);
}

.editor-shell__body {
  flex: 1;
  min-height: 0;
  display: flex;
  overflow: hidden;
}

.editor-shell__main {
  flex: 1;
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.editor-shell__workspace {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
