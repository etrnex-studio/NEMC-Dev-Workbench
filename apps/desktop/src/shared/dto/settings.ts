import type { ThemePreference } from '../theme'

/** 界面语言。zh-CN 为源语言；en-US 为机器翻译，未经人工复审。 */
export const LOCALES = ['zh-CN', 'en-US'] as const
export type Locale = (typeof LOCALES)[number]

/** 应用内更新设置；autoCheck 为启动后自动检查，prerelease 为是否接收测试版（默认关闭）。 */
export interface UpdateSettings {
  autoCheck: boolean
  prerelease: boolean
}

/** 应用设置：只存非敏感信息，保存在 userData/settings.json。 */
export interface AppSettings {
  locale: Locale
  /** 界面主题；system 为跟随系统。 */
  theme: ThemePreference
  /** 手动指定的 git 可执行文件；null 为自动查找。 */
  gitPath: string | null
  /** 资源库根目录；null 表示尚未确认（首次使用项目功能时选择）。 */
  libraryPath: string | null
  /** 用户添加的开发包目录（docs/architecture/devpacks.md §2）。 */
  devpackDirs: string[]
  /** 默认开发包；null 时使用最新的完整版本。 */
  devpackDefault: { version: string; path: string } | null
  /** 启动开发包时追加的参数。 */
  devpackLaunchArgs: string
  /** 手动指定的 mcdk.exe；null 为自动查找。 */
  mcdkPath: string | null
  /** 手动指定的 tracy-profiler.exe；null 时用工作台下载的。 */
  tracyPath: string | null
  /** 手动指定的 Python 2.7 解释器（模拟审查用）；null 为自动检测。 */
  pythonPath: string | null
  /** 测试存档与测试日志的根目录；null 为资源库。 */
  storageRoot: string | null
  /** 单独指定了位置的项目：项目 ID → 目录。只在本机有效。 */
  projectStorage: Record<string, string>
  /** 应用内更新设置。 */
  updates: UpdateSettings
}

/** 界面可以修改的设置；git 路径只能经系统对话框选择。 */
export type AppSettingsPatch = Partial<Pick<AppSettings, 'locale' | 'theme'>> & {
  updates?: Partial<UpdateSettings>
}
