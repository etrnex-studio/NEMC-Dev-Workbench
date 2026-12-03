/** 可交互拖拽停靠布局状态：管理四停靠槽位交换、分割线尺寸、面板折起与本地持久化。 */
import { ref, watch } from 'vue'

export type DockSlot = 'leftTop' | 'leftBottom' | 'bottom' | 'right'
export type DockPanelId = 'outline' | 'palette' | 'assets' | 'inspector'

export interface DockLayoutState {
  readonly slots: Readonly<Record<DockSlot, DockPanelId>>
  readonly leftWidth: number
  readonly leftTopRatio: number
  readonly bottomHeight: number
  readonly rightWidth: number
  readonly showLeft: boolean
  readonly showBottom: boolean
  readonly showRight: boolean
  readonly collapsed: Readonly<Record<DockPanelId, boolean>>
}

const STORAGE_KEY = 'nw.studioEditor.dockLayout.v2'
const ALL_PANELS: readonly DockPanelId[] = ['outline', 'palette', 'assets', 'inspector']

const DEFAULT_LAYOUT: DockLayoutState = {
  slots: {
    leftTop: 'outline',
    leftBottom: 'palette',
    bottom: 'assets',
    right: 'inspector'
  },
  leftWidth: 276,
  leftTopRatio: 0.56,
  bottomHeight: 244,
  rightWidth: 344,
  showLeft: true,
  showBottom: true,
  showRight: true,
  collapsed: { outline: false, palette: false, assets: false, inspector: false }
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val))
}

function isValidSlots(raw: unknown): raw is Record<DockSlot, DockPanelId> {
  if (!raw || typeof raw !== 'object') return false
  const rec = raw as Record<string, unknown>
  const vals = [rec['leftTop'], rec['leftBottom'], rec['bottom'], rec['right']]
  return ALL_PANELS.every((p) => vals.includes(p)) && new Set(vals).size === ALL_PANELS.length
}

function loadSavedLayout(): DockLayoutState {
  try {
    const text = window.localStorage.getItem(STORAGE_KEY)
    if (!text) return DEFAULT_LAYOUT
    const parsed = JSON.parse(text) as Partial<DockLayoutState>
    if (!isValidSlots(parsed.slots)) return DEFAULT_LAYOUT
    return {
      slots: parsed.slots,
      leftWidth: clamp(Number(parsed.leftWidth ?? DEFAULT_LAYOUT.leftWidth), 200, 460),
      leftTopRatio: clamp(Number(parsed.leftTopRatio ?? DEFAULT_LAYOUT.leftTopRatio), 0.25, 0.78),
      bottomHeight: clamp(Number(parsed.bottomHeight ?? DEFAULT_LAYOUT.bottomHeight), 130, 420),
      rightWidth: clamp(Number(parsed.rightWidth ?? DEFAULT_LAYOUT.rightWidth), 260, 520),
      showLeft: parsed.showLeft ?? true,
      showBottom: parsed.showBottom ?? true,
      showRight: parsed.showRight ?? true,
      collapsed: { ...DEFAULT_LAYOUT.collapsed, ...(parsed.collapsed ?? {}) }
    }
  } catch {
    return DEFAULT_LAYOUT
  }
}

function persistLayout(next: DockLayoutState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // 隐私模式或存储受限时静默忽略持久化错误
  }
}

function swapPanelSlot(
  state: DockLayoutState,
  panelId: DockPanelId,
  targetSlot: DockSlot
): DockLayoutState {
  const cur = state.slots
  const sourceSlot = (Object.keys(cur) as DockSlot[]).find((s) => cur[s] === panelId)
  if (!sourceSlot || sourceSlot === targetSlot) return state
  return {
    ...state,
    slots: { ...cur, [sourceSlot]: cur[targetSlot], [targetSlot]: panelId }
  }
}

function toggleDockRegion(
  state: DockLayoutState,
  region: 'left' | 'bottom' | 'right'
): DockLayoutState {
  if (region === 'left') return { ...state, showLeft: !state.showLeft }
  if (region === 'bottom') return { ...state, showBottom: !state.showBottom }
  return { ...state, showRight: !state.showRight }
}

export function useDockLayout() {
  const layout = ref<DockLayoutState>(loadSavedLayout())
  const draggingPanel = ref<DockPanelId | null>(null)
  watch(layout, (val) => persistLayout(val), { deep: true })

  return {
    layout,
    draggingPanel,
    movePanel: (panelId: DockPanelId, targetSlot: DockSlot): void => {
      layout.value = swapPanelSlot(layout.value, panelId, targetSlot)
    },
    resizeLeft: (delta: number): void => {
      layout.value = {
        ...layout.value,
        leftWidth: clamp(Math.round(layout.value.leftWidth + delta), 200, 460)
      }
    },
    resizeRight: (delta: number): void => {
      layout.value = {
        ...layout.value,
        rightWidth: clamp(Math.round(layout.value.rightWidth - delta), 260, 520)
      }
    },
    resizeBottom: (delta: number): void => {
      layout.value = {
        ...layout.value,
        bottomHeight: clamp(Math.round(layout.value.bottomHeight - delta), 130, 420)
      }
    },
    resizeLeftSplit: (delta: number, totalHeight: number): void => {
      if (totalHeight < 120) return
      const next = layout.value.leftTopRatio + delta / totalHeight
      layout.value = { ...layout.value, leftTopRatio: clamp(Number(next.toFixed(3)), 0.25, 0.78) }
    },
    toggleRegion: (region: 'left' | 'bottom' | 'right'): void => {
      layout.value = toggleDockRegion(layout.value, region)
    },
    toggleCollapse: (panelId: DockPanelId): void => {
      layout.value = {
        ...layout.value,
        collapsed: { ...layout.value.collapsed, [panelId]: !layout.value.collapsed[panelId] }
      }
    },
    resetLayout: (): void => {
      layout.value = DEFAULT_LAYOUT
    }
  }
}
