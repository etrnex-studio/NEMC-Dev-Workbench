/** MCDK：开发测试的驱动（ADR-0019）；工作台负责发现、下载与版本检查。 */

/** found 可用；outdated 低于最低版本；unknown 能用但读不出版本；missing 没找到；invalid 指定的路径不可用。 */
export type McdkState = 'found' | 'outdated' | 'unknown' | 'missing' | 'invalid'

/** custom 设置中指定；env 环境变量 MCDK_PATH；path 系统 PATH；downloaded 工作台下载；scanned 扫描常见位置。 */
export type McdkSource = 'custom' | 'env' | 'path' | 'downloaded' | 'scanned'

export interface McdkStatus {
  readonly state: McdkState
  /** 正在使用（或手动指定但不可用）的 mcdk.exe。 */
  readonly path: string | null
  readonly source: McdkSource | null
  /** 例如 1.6.5；读不出时为 null。 */
  readonly version: string | null
  readonly minimumVersion: string
  /** 设置中手动指定的路径。 */
  readonly customPath: string | null
  /** 同目录下有多开需要的 mcdev-lane-shim.dll。 */
  readonly lane: boolean
  /** 同目录下有 Native 性能分析需要的 mcdev-tracy-bridge.dll。 */
  readonly profiler: boolean
}

/** 发布页上的最新版本与当前版本的比较；当前版本读不出时 newer 为 null。 */
export interface McdkUpdate {
  readonly latest: string
  readonly current: string | null
  readonly newer: boolean | null
}

export interface McdkDownloadResult {
  readonly tag: string
  readonly status: McdkStatus
}

/** 快捷键：网易 ModAPI 的 KeyBoardType 键码（与 Windows 虚拟键码一致，R 为 82）；null 为不绑定。 */
interface McdkKeys {
  readonly reload: number | null
  readonly reloadWorld: number | null
  readonly reloadAddon: number | null
  readonly reloadShaders: number | null
  /** 在所有界面都响应热更新快捷键（默认只在 HUD 界面）。 */
  readonly global: boolean
}

export type McdkCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'

export interface McdkWindowStyle {
  readonly alwaysOnTop: boolean
  readonly hideTitleBar: boolean
  readonly hideTaskbarIcon: boolean
  /** #rrggbb；null 为系统默认。 */
  readonly titleBarColor: string | null
  /** 0–255；null 为不透明。 */
  readonly opacity: number | null
  readonly size: { readonly width: number; readonly height: number } | null
  readonly position: { readonly x: number; readonly y: number } | null
  /** 锁定在屏幕一角（优先于 position）。 */
  readonly corner: McdkCorner | null
}

/** C++ 插件声明；路径只能经系统对话框添加。 */
export interface McdkPlugin {
  /** 本机生成的标识，用来对应列表里的条目。 */
  readonly key: string
  /** 插件目录（含 plugin.json）或动态库。 */
  readonly path: string
  readonly enable: boolean
  /** 期望的插件 id；为空时不比对。 */
  readonly id: string
  /** 加载顺序，小的先加载。 */
  readonly priority: number
  /** 原样传给插件的配置（JSON 对象的文本）。 */
  readonly config: string
}

/**
 * MCDK 设置：每次启动时写进各存档的配置。存档自己的世界选项在新建存档时设置；
 * 多开模式由 MCDK 强制的项（包的链接方式、MCP 服务）不在这里。
 */
export interface McdkOptions {
  readonly autoJoin: boolean
  /** 后台模式（mcdk run --background）：游戏窗口不抢前台；置顶不生效。 */
  readonly background: boolean
  /** 附加调试模组：游戏内快捷键热更新，Python 输出加 [Python] 前缀。 */
  readonly debugMod: boolean
  /** 日志获取方式：stdio 为管道（默认），safaia 为实验性的 Safaia 协议。 */
  readonly logProtocol: 'stdio' | 'safaia'
  readonly hotReload: {
    readonly mods: boolean
    readonly ui: boolean
    readonly shaders: boolean
    readonly materials: boolean
    readonly particles: boolean
  }
  readonly keys: McdkKeys
  /** 实验性玩法：只在创建世界时写入。 */
  readonly experiments: {
    readonly dataDrivenBiomes: boolean
    readonly upcomingCreatorFeatures: boolean
    readonly experimentalCreatorCameras: boolean
    readonly gametest: boolean
    readonly deferredTechnicalPreview: boolean
  }
  readonly player: {
    readonly name: string
    /** 皮肤贴图（png）；null 为默认皮肤。只能经系统对话框选择。 */
    readonly skin: string | null
    readonly slim: boolean
  }
  readonly window: McdkWindowStyle
  readonly netease: { readonly chatExtension: boolean }
  /** 调试器的端口固定，多个实例同时启用会冲突。 */
  readonly debuggers: {
    readonly modpc: { readonly enabled: boolean; readonly port: number }
    readonly ptvsd: { readonly enabled: boolean; readonly port: number }
  }
  readonly plugins: readonly McdkPlugin[]
}

/** 经系统对话框选择的路径：皮肤贴图、插件目录或插件动态库。 */
export type McdkPathTarget = 'skin' | 'pluginDir' | 'pluginFile'

/** 经工作台离箱运行 mcdk 命令行的结果。 */
export interface McdkCliResult {
  readonly code: number | null
  readonly stdout: string
  readonly stderr: string
  readonly truncated: boolean
  readonly durationMs: number
}
