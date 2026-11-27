/** 项目“更多”菜单中各处共用的项：导出与移除、删除（危险操作用警示色标出）。 */
import { PROJECT_KINDS } from '@workbench/shared'
import { h } from 'vue'
import type { DropdownOption } from 'naive-ui'
import type { ExportFormat, ProjectType } from '../../../../shared/dto/projects'

type Translate = (key: string, values?: Record<string, unknown>) => string

/** 菜单键 export:<格式>。 */
export const exportFormatOf = (key: string): ExportFormat | null => {
  const [kind, format] = key.split(':')
  return kind === 'export' && (format === 'mcaddon' || format === 'mcworld' || format === 'zip')
    ? format
    : null
}

export function exportOptions(t: Translate, type: ProjectType | null): DropdownOption[] {
  return PROJECT_KINDS[type ?? 'addon'].exportFormats.map((format) => ({
    key: `export:${format}`,
    label: t('projects.actions.exportAs', { ext: `.${format}` })
  }))
}

const toned = (text: string, tone: 'warning' | 'error') => () =>
  h('span', { style: { color: `var(--nw-${tone})` } }, text)

/** 移除项目（只删登记，橙色）与删除项目（移到回收站，红色）。 */
export function dangerOptions(t: Translate, withDelete: boolean): DropdownOption[] {
  return [
    { key: 'remove', label: toned(t('projects.actions.remove'), 'warning') },
    ...(withDelete ? [{ key: 'delete', label: toned(t('projects.actions.delete'), 'error') }] : [])
  ]
}
