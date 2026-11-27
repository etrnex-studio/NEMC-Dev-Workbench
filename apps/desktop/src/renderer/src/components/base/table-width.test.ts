import { describe, expect, it } from 'vitest'
import type { DataTableColumns } from 'naive-ui'
import { tableScrollX } from './table-width'

type Row = { id: string }

describe('tableScrollX', () => {
  it('累加 width，没有时取 minWidth，都没有按默认宽度估算', () => {
    const columns: DataTableColumns<Row> = [
      { key: 'a', title: 'A', width: 100 },
      { key: 'b', title: 'B', minWidth: 200 },
      { key: 'c', title: 'C' }
    ]
    expect(tableScrollX(columns)).toBe(420)
  })

  it('选择列较窄，分组列按子列计算', () => {
    const columns: DataTableColumns<Row> = [
      { type: 'selection' },
      {
        title: 'G',
        key: 'g',
        children: [
          { key: 'x', title: 'X', width: 80 },
          { key: 'y', title: 'Y', width: '90px' }
        ]
      }
    ]
    expect(tableScrollX(columns)).toBe(48 + 170)
  })
})
