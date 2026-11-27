/** 应用与运行时版本信息，用于“关于”页与问题反馈。 */
export interface AppInfo {
  name: string
  version: string
  /** 与 Node 的 process.platform 取值一致；用 string 以免渲染进程依赖 Node 类型。 */
  platform: string
  versions: {
    electron: string
    chrome: string
    node: string
  }
}

/** 随应用分发的第三方依赖许可，由构建时的许可收集插件生成。 */
export interface LicenseEntry {
  name: string
  version: string
  /** SPDX 许可表达式，例如 MIT、(MIT OR Apache-2.0)。 */
  license: string
  repository?: string
  /** 许可正文；包内没有许可文件时为空。 */
  text?: string
}

export interface LicenseReport {
  entries: LicenseEntry[]
  /** 是否包含主进程与渲染进程两份清单；开发模式下渲染进程清单可能缺失。 */
  complete: boolean
}
