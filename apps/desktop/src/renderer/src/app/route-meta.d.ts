import 'vue-router'

declare module 'vue-router' {
  /** 路由元信息：文本一律是 i18n 键，由页面翻译后显示。 */
  interface RouteMeta {
    titleKey?: string
    groupKey?: string
    /** 上架与资源管理的子页面归属的三级标签（路由名）。 */
    listingTab?: string
    /** 独立窗口的页面（例如日志窗口）：不带侧栏与标题栏外壳。 */
    bare?: boolean
  }
}
