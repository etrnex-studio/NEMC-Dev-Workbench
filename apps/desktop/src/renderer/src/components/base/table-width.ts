import type { DataTableColumns } from 'naive-ui'

// 未声明宽度的列按此估算；选择框与展开列固定较窄
const FALLBACK = 120
const NARROW = 48

type Column<T> = DataTableColumns<T>[number]

function columnWidth<T>(column: Column<T>): number {
  if ('type' in column && (column.type === 'selection' || column.type === 'expand')) return NARROW
  if ('children' in column && column.children) return tableScrollX(column.children)
  const declared = 'width' in column ? column.width : undefined
  const min = 'minWidth' in column ? column.minWidth : undefined
  const value = Number.parseFloat(String(declared ?? min ?? ''))
  return Number.isFinite(value) && value > 0 ? value : FALLBACK
}

/**
 * 表格的横向滚动宽度：各列 width（没有时取 minWidth）之和。
 * 所有表格都传给 scroll-x，窗口较窄时在表格内部横向滚动，不会裁掉右侧的列。
 */
export function tableScrollX<T>(columns: DataTableColumns<T>): number {
  return columns.reduce((sum, column) => sum + columnWidth(column), 0)
}
