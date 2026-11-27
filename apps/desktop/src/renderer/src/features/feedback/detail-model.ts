/** 详情侧栏的数据：反馈、退款与评论各自组装；能回复时带上字数上限与提交动作。 */
interface DetailField {
  readonly label: string
  readonly value: string
  /** 有值时显示为可点击的下载地址。 */
  readonly link?: string
}

interface DetailAction {
  readonly label: string
  readonly run: () => void
}

interface DetailReply {
  readonly placeholder: string
  /** 回复框上方的一行说明，例如回复会怎样送达。 */
  readonly hint: string
  readonly max: number
  readonly submitText: string
  /** 提交成功时返回 true。 */
  readonly submit: (content: string) => Promise<boolean>
}

export interface DetailModel {
  /** 行的标识；列表刷新后按它重新取这一行。 */
  readonly key: string
  /** 侧栏标题：相关模组。 */
  readonly title: string
  readonly author: string
  /** 作者下方的一行小字，例如玩家 UID。 */
  readonly authorNote: string
  readonly time: string
  /** 星级 1–5；没有时为 null。 */
  readonly stars: number | null
  readonly chips: readonly string[]
  readonly content: string
  readonly images: readonly string[]
  readonly fields: readonly DetailField[]
  /** 已有的开发者回复。 */
  readonly replies: readonly string[]
  readonly actions: readonly DetailAction[]
  /** 不能回复时为 null。 */
  readonly reply: DetailReply | null
}
