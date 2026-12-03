/** 新建资产向导的分类与模板元数据目录。 */
import type { Component } from 'vue'
import { AppWindow, Braces, FileCode2, LayoutGrid, PanelTop } from 'lucide-vue-next'

export type CreateAssetCategory = 'featured' | 'ui' | 'config' | 'script'

export const CREATE_ASSET_ICONS: Readonly<Record<CreateAssetTemplateItem['icon'], Component>> = {
  panel: LayoutGrid,
  screen: AppWindow,
  dialog: PanelTop,
  json: Braces,
  python: FileCode2
}

type CreateAssetTemplateId =
  'ui_panel' | 'ui_base_screen' | 'ui_dialog' | 'json_config' | 'python_script'

export interface CreateAssetTemplateItem {
  readonly id: CreateAssetTemplateId
  readonly categories: readonly CreateAssetCategory[]
  readonly icon: 'panel' | 'screen' | 'dialog' | 'json' | 'python'
  readonly isUi: boolean
  readonly uiTemplate?: 'panel' | 'base_screen' | 'dialog'
  readonly projectFileKind?: 'json_config' | 'python_script'
  readonly ext: '.json' | '.py'
  readonly dirHint: string
  readonly titleKey: string
  readonly summaryKey: string
  readonly descKey: string
}

export const CREATE_ASSET_CATEGORIES: readonly {
  readonly id: CreateAssetCategory
  readonly labelKey: string
}[] = [
  { id: 'featured', labelKey: 'studioEditor.createWizard.categories.featured' },
  { id: 'ui', labelKey: 'studioEditor.createWizard.categories.ui' },
  { id: 'config', labelKey: 'studioEditor.createWizard.categories.config' },
  { id: 'script', labelKey: 'studioEditor.createWizard.categories.script' }
]

export const DEFAULT_ASSET_TEMPLATE: CreateAssetTemplateItem = {
  id: 'ui_panel',
  categories: ['featured', 'ui'],
  icon: 'panel',
  isUi: true,
  uiTemplate: 'panel',
  ext: '.json',
  dirHint: 'resource_pack/ui/',
  titleKey: 'studioEditor.createWizard.templates.uiPanelTitle',
  summaryKey: 'studioEditor.createWizard.templates.uiPanelSummary',
  descKey: 'studioEditor.createWizard.templates.uiPanelDesc'
}

export const CREATE_ASSET_TEMPLATES: readonly CreateAssetTemplateItem[] = [
  DEFAULT_ASSET_TEMPLATE,
  {
    id: 'ui_base_screen',
    categories: ['featured', 'ui'],
    icon: 'screen',
    isUi: true,
    uiTemplate: 'base_screen',
    ext: '.json',
    dirHint: 'resource_pack/ui/',
    titleKey: 'studioEditor.createWizard.templates.uiBaseScreenTitle',
    summaryKey: 'studioEditor.createWizard.templates.uiBaseScreenSummary',
    descKey: 'studioEditor.createWizard.templates.uiBaseScreenDesc'
  },
  {
    id: 'ui_dialog',
    categories: ['ui'],
    icon: 'dialog',
    isUi: true,
    uiTemplate: 'dialog',
    ext: '.json',
    dirHint: 'resource_pack/ui/',
    titleKey: 'studioEditor.createWizard.templates.uiDialogTitle',
    summaryKey: 'studioEditor.createWizard.templates.uiDialogSummary',
    descKey: 'studioEditor.createWizard.templates.uiDialogDesc'
  },
  {
    id: 'json_config',
    categories: ['featured', 'config'],
    icon: 'json',
    isUi: false,
    projectFileKind: 'json_config',
    ext: '.json',
    dirHint: 'resource_pack/',
    titleKey: 'studioEditor.createWizard.templates.jsonConfigTitle',
    summaryKey: 'studioEditor.createWizard.templates.jsonConfigSummary',
    descKey: 'studioEditor.createWizard.templates.jsonConfigDesc'
  },
  {
    id: 'python_script',
    categories: ['script'],
    icon: 'python',
    isUi: false,
    projectFileKind: 'python_script',
    ext: '.py',
    dirHint: 'behavior_pack/scripts/',
    titleKey: 'studioEditor.createWizard.templates.pythonScriptTitle',
    summaryKey: 'studioEditor.createWizard.templates.pythonScriptSummary',
    descKey: 'studioEditor.createWizard.templates.pythonScriptDesc'
  }
]
