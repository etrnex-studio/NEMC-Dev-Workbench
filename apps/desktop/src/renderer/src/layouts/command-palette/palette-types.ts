/** 命令面板的条目、分组与前缀模式类型定义。 */
import type { Component } from 'vue'

export type PalettePrefix = '' | '>' | '@' | '?'

export type PaletteGroupId = 'recent' | 'projects' | 'pages' | 'commands' | 'components' | 'docs'

export interface PaletteSubAction {
  readonly id: string
  readonly label: string
  readonly icon: Component
  readonly run: () => void | Promise<void>
}

export interface PaletteItem {
  readonly id: string
  readonly group: PaletteGroupId
  readonly title: string
  readonly subtitle?: string
  readonly badge?: string
  readonly icon: Component
  readonly keywords?: readonly string[]
  readonly actions?: readonly PaletteSubAction[]
  readonly recordRecent?: boolean
  readonly run: () => void | Promise<void>
}

export interface PaletteSection {
  readonly id: PaletteGroupId
  readonly items: readonly PaletteItem[]
}

export interface PaletteModeOption {
  readonly prefix: PalettePrefix
  readonly labelKey: string
}

export const PALETTE_MODES: readonly PaletteModeOption[] = [
  { prefix: '', labelKey: 'palette.modes.all' },
  { prefix: '>', labelKey: 'palette.modes.commands' },
  { prefix: '@', labelKey: 'palette.modes.projects' },
  { prefix: '?', labelKey: 'palette.modes.docs' }
]
