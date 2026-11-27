/** 存储：测试存档、测试日志与缓存的位置、占用、迁移与清理（docs/architecture/local-storage.md）。 */

/** saves 测试存档（MCDK 的 Lane）；logs 测试日志；cache 缓存；appLogs 应用自身的日志；toolkits 下载的开发套件。 */
export type StorageCategory = 'saves' | 'logs' | 'cache' | 'appLogs' | 'toolkits'

/** 可以在存储设置里一键清理的类别（测试存档在项目里逐个删除，开发套件在开发套件页管理）。 */
export type StorageCleanable = Exclude<StorageCategory, 'saves' | 'toolkits'>

type StorageUsage = Readonly<Record<StorageCategory, number>>

export interface StorageOverview {
  /** 存放测试数据的根目录；默认是资源库。 */
  readonly root: string
  readonly custom: boolean
  readonly usage: StorageUsage
  /** 有测试正在运行时不能迁移或清理测试数据。 */
  readonly busy: boolean
}

export interface ProjectStorageView {
  readonly projectId: string
  /** 这个项目的测试存档与日志所在目录。 */
  readonly dir: string
  /** 是否为这个项目单独指定了位置。 */
  readonly custom: boolean
  readonly usage: { readonly saves: number; readonly logs: number }
  readonly busy: boolean
}

/** 可以单独清理的项目数据。 */
export type ProjectCleanTarget = 'logs' | 'saves'
