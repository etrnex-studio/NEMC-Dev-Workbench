/** 插件中心组合式状态：拆分列表过滤、详情同步、市场与安装动作以控制函数规模。 */
import { computed, onBeforeUnmount, ref, shallowRef, watch, type Ref, type ShallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { isOk, type Result } from '@workbench/shared'
import type { PluginPermission } from '@workbench/plugin-contract'
import { useMessage } from 'naive-ui'
import type {
  PluginDetail,
  PluginInspectSourceInput,
  PluginInstallPreview,
  PluginMarketCatalog,
  PluginRegistryEntry,
  PluginSummary
} from '../../../../../shared/dto/plugins'
import { useRequest } from '../../../composables/use-request'
import { pluginsApi } from '../../../domains/plugins'
import { usePluginsStore } from '../../../stores/plugins.store'

export type PluginsHubTab = 'installed' | 'market' | 'sources'

interface HubState {
  readonly activeTab: Ref<PluginsHubTab>
  readonly search: Ref<string>
  readonly selectedId: Ref<string | null>
  readonly selectedViewId: Ref<string | null>
  readonly selectedDetail: ShallowRef<PluginDetail | null>
  readonly liveLogs: Ref<string[]>
}

function useMarketLoader(activeTab: Ref<PluginsHubTab>) {
  const { run } = useRequest()
  const marketCatalog = shallowRef<PluginMarketCatalog | null>(null)
  const marketLoading = ref(false)

  async function loadMarket(forceRefresh = false): Promise<void> {
    marketLoading.value = true
    try {
      const catalog = await run(() => pluginsApi.marketList(forceRefresh))
      if (catalog) marketCatalog.value = catalog
    } finally {
      marketLoading.value = false
    }
  }

  watch(activeTab, (tab) => {
    if (tab === 'market' && !marketCatalog.value) void loadMarket(false)
  })

  return { marketCatalog, marketLoading, loadMarket }
}

function createBusyRunner(flag: Ref<boolean>) {
  return async (fn: () => Promise<void>): Promise<void> => {
    flag.value = true
    try {
      await fn()
    } finally {
      flag.value = false
    }
  }
}

function useInstallFlow(activeTab: Ref<PluginsHubTab>, selectPlugin: (pluginId: string) => void) {
  const { t } = useI18n()
  const { run } = useRequest()
  const store = usePluginsStore()
  const inspectBusy = ref(false)
  const installPreview = shallowRef<PluginInstallPreview | null>(null)
  const installBusy = ref(false)
  const withInspect = createBusyRunner(inspectBusy)
  const withInstall = createBusyRunner(installBusy)

  const inspectSource = (input: PluginInspectSourceInput) =>
    withInspect(async () => {
      const preview = await run(() => pluginsApi.inspectSource(input))
      if (preview) installPreview.value = preview
    })

  const confirmInstall = (enableNow: boolean, perms?: readonly PluginPermission[]) =>
    withInstall(async () => {
      const preview = installPreview.value
      if (!preview) return
      const granted = perms ?? preview.permissions.map((item) => item.permission)
      const toast = enableNow
        ? t('plugins.toast.installedAndEnabled')
        : t('plugins.toast.installed')
      const detail = await run(
        () =>
          pluginsApi.installConfirm({
            previewId: preview.previewId,
            enableNow,
            grantedPermissions: granted
          }),
        toast
      )
      if (!detail) return
      installPreview.value = null
      activeTab.value = 'installed'
      await store.refresh()
      selectPlugin(detail.id)
    })

  return {
    inspectBusy,
    installPreview,
    installBusy,
    inspectSource,
    pickAndInspectArchive: async () => {
      const filePath = await run(() => pluginsApi.pickArchive())
      if (filePath) await inspectSource({ kind: 'archive', filePath })
    },
    pickAndInspectDevDir: async () => {
      const dirPath = await run(() => pluginsApi.pickDevDir())
      if (dirPath) await inspectSource({ kind: 'dev-dir', dirPath })
    },
    confirmInstall
  }
}

function createDetailLoader(state: HubState) {
  const store = usePluginsStore()
  const detailLoading = ref(false)
  let generation = 0

  async function loadDetail(pluginId: string | null): Promise<void> {
    const current = ++generation
    if (!pluginId) {
      state.selectedDetail.value = null
      state.liveLogs.value = []
      detailLoading.value = false
      return
    }
    detailLoading.value = true
    try {
      const result = await store.fetchDetail(pluginId)
      if (current === generation && isOk(result) && state.selectedId.value === pluginId) {
        state.selectedDetail.value = result.value
        state.liveLogs.value = [...result.value.recentLogs]
      }
    } finally {
      if (current === generation) detailLoading.value = false
    }
  }

  return { detailLoading, loadDetail }
}

function usePluginSelection(state: HubState) {
  const route = useRoute()
  const router = useRouter()
  const store = usePluginsStore()
  const { detailLoading, loadDetail } = createDetailLoader(state)

  watch(
    () => [route.params.pluginId, route.params.viewId] as const,
    () => {
      const pId = typeof route.params.pluginId === 'string' ? route.params.pluginId : ''
      const vId = typeof route.params.viewId === 'string' ? route.params.viewId : ''
      if (pId) {
        state.activeTab.value = 'installed'
        state.selectedId.value = pId
        state.selectedViewId.value = vId || null
      } else if (!state.selectedId.value && store.plugins.length > 0) {
        state.selectedId.value = store.plugins[0]?.id ?? null
      }
    },
    { immediate: true }
  )

  watch(
    () => store.plugins,
    (list) => {
      if (state.selectedId.value && list.some((p) => p.id === state.selectedId.value)) {
        void loadDetail(state.selectedId.value)
      } else {
        state.selectedId.value = list[0]?.id ?? null
      }
    }
  )

  watch(state.selectedId, (id) => void loadDetail(id), { immediate: true })

  const unsubLog = pluginsApi.onLogLine((ev) => {
    if (ev.pluginId === state.selectedId.value) {
      state.liveLogs.value = [...state.liveLogs.value, ...ev.lines].slice(-500)
    }
  })
  onBeforeUnmount(unsubLog)

  function selectPlugin(pluginId: string, viewId?: string | null): void {
    state.selectedId.value = pluginId
    state.selectedViewId.value = viewId ?? null
    void router.replace({
      name: 'plugins',
      params: { pluginId, ...(viewId ? { viewId } : {}) }
    })
  }

  return { detailLoading, loadDetail, selectPlugin }
}

function usePluginLifecycle(state: HubState) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const store = usePluginsStore()
  const actionBusy = ref(false)
  const withBusy = createBusyRunner(actionBusy)
  const runDetail = (pluginId: string, call: () => Promise<Result<PluginDetail>>, toast: string) =>
    withBusy(async () => {
      const detail = await run(call, toast)
      if (detail && state.selectedId.value === pluginId) state.selectedDetail.value = detail
    })

  return {
    actionBusy,
    toggleEnabled: (id: string, enabled: boolean) =>
      runDetail(
        id,
        () => store.setEnabled(id, enabled),
        enabled ? t('plugins.toast.enabled') : t('plugins.toast.disabled')
      ),
    reloadPlugin: (id: string) =>
      withBusy(async () => {
        if (!(await run(() => store.setEnabled(id, false)))) return
        const on = await run(() => store.setEnabled(id, true), t('plugins.toast.reloaded'))
        if (on && state.selectedId.value === id) state.selectedDetail.value = on
      }),
    rollbackPlugin: (id: string) =>
      runDetail(id, () => store.rollback(id), t('plugins.toast.rolledBack')),
    updatePermissions: (id: string, perms: readonly PluginPermission[]) =>
      runDetail(id, () => store.setPermissions(id, perms), t('plugins.toast.permissionsUpdated')),
    uninstallPlugin: (id: string, removeData: boolean) =>
      withBusy(async () => {
        const res = await run(() => store.uninstall(id, removeData), t('plugins.toast.uninstalled'))
        if (res !== undefined && state.selectedId.value === id) {
          state.selectedId.value = null
          state.selectedDetail.value = null
        }
      }),
    executeCommand: async (id: string, cid: string) => {
      if ((await run(() => store.runCommand(id, cid))) !== undefined) {
        message.success(t('plugins.toast.commandRan'))
      }
    },
    openViewWindow: (id: string, viewId: string) =>
      run(() => pluginsApi.openView({ pluginId: id, viewId, mode: 'window' })).then(() => undefined)
  }
}

function matchesSearch<
  T extends Pick<PluginSummary | PluginRegistryEntry, 'id' | 'name' | 'description'>
>(items: readonly T[], query: string): readonly T[] {
  const q = query.trim().toLowerCase()
  if (!q) return items
  return items.filter(
    (item) =>
      item.name.toLowerCase().includes(q) ||
      item.id.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
  )
}

export function usePluginsHub() {
  const store = usePluginsStore()
  const state: HubState = {
    activeTab: ref<PluginsHubTab>('installed'),
    search: ref(''),
    selectedId: ref<string | null>(null),
    selectedViewId: ref<string | null>(null),
    selectedDetail: shallowRef<PluginDetail | null>(null),
    liveLogs: ref<string[]>([])
  }

  const selection = usePluginSelection(state)
  const market = useMarketLoader(state.activeTab)
  const install = useInstallFlow(state.activeTab, selection.selectPlugin)
  const lifecycle = usePluginLifecycle(state)

  const filteredPlugins = computed(() => matchesSearch(store.plugins, state.search.value))
  const filteredMarket = computed(() =>
    matchesSearch(market.marketCatalog.value?.entries ?? [], state.search.value)
  )

  async function refreshAll(): Promise<void> {
    await store.refresh()
    if (state.selectedId.value) await selection.loadDetail(state.selectedId.value)
  }

  return {
    store,
    ...state,
    filteredPlugins,
    filteredMarket,
    refreshAll,
    clearLogs: (): void => void (state.liveLogs.value = []),
    ...selection,
    ...market,
    ...install,
    ...lifecycle
  }
}
