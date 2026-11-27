/** 表格行内的一个操作按钮。 */
export interface RowButton {
  readonly key: string
  readonly label: string
  /** 主动作显示在行内，其余收进“更多”。 */
  readonly primary: boolean
  readonly disabled?: boolean
  /** 按钮后的提示（例如定时上架时间）。 */
  readonly tip?: string
  readonly run: () => void
}
