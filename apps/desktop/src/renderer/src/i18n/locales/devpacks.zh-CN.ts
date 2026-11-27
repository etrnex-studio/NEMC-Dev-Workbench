/** 开发包页与侧栏提示的界面文本（简体中文，源语言）。 */
export default {
  intro: '开发包是测试用的开发版游戏客户端，新版本需由 MC Studio 下载。工作台暂不提供在线更新。',
  hint: { none: '未安装', update: 'Update!', attention: '需处理' },
  actions: {
    rescan: '重新扫描',
    addDir: '添加目录',
    removeDir: '移出列表',
    setDefault: '设为默认',
    resetDefault: '恢复自动选择',
    openFolder: '打开目录',
    verify: '完整性校验',
    cancel: '取消',
    launch: '启动',
    more: '更多操作',
    openStudio: '打开 MC Studio',
    checkInStudio: '在 MC Studio 中检查更新',
    useVersion: '改用 {version}'
  },
  overview: {
    title: '概览',
    defaultVersion: '默认版本',
    auto: '自动',
    autoDesc: '未指定时使用最新的完整版本',
    noDefault: '没有可用的完整版本',
    updates: '更新',
    officialLatest: '官方最新版本',
    officialUnknown: '无法自动获取官方最新版本，MC Studio 登录后会自动检查并下载',
    mcstudio: 'MC Studio 目录',
    mcstudioMissing: '未检测到 MC Studio 的下载目录',
    notDownloaded: '尚未下载',
    detectedBy: { registry: '从注册表读取', drive: '在磁盘根目录找到', user: '手动添加' },
    userDirs: '添加的目录',
    noUserDirs: '没有添加目录',
    dirMissing: '目录不存在'
  },
  source: { mcstudio: 'MC Studio', custom: '添加的目录' },
  problems: {
    missing: '缺失',
    updating: '更新未完成',
    verifyFailed: '校验未通过',
    noManifest: '无清单'
  },
  defaultTag: '默认',
  latestTag: '最新',
  size: { pending: '统计中…' },
  list: {
    title: '本机版本（{n}）',
    note: '此处可直接启动开发包客户端；若要装载组件，请在项目 › 开发测试中使用。'
  },
  launchArgs: {
    label: '启动参数',
    placeholder: '额外参数，例如 screenSizeWidth=1280 screenSizeHeight=720',
    save: '保存',
    hint: '每次启动都会使用这些额外参数，包括开发测试。'
  },
  card: {
    noManifest: '没有文件清单，无法判断完整性',
    missing: '缺少 {count} 个文件',
    noExe: '缺少可执行文件',
    updating: 'MC Studio 还没有完成这个版本的更新，请在 MC Studio 中完成后再使用'
  },
  notices: {
    official: {
      title: '有新版本 {version}',
      desc: '本机还没有这个版本，需要在 MC Studio 中下载，下载完成后点“重新扫描”。'
    },
    updating: {
      title: '{version} 的更新还没有完成',
      desc: '版本目录中的文件与目标清单不一致，请在 MC Studio 中完成更新后再使用这个版本。'
    },
    downloading: {
      title: 'MC Studio 正在下载 {version}',
      desc: '下载完成后点“重新扫描”，新版本会出现在列表中。'
    },
    newer: {
      title: '已下载新版本 {version}',
      desc: '默认版本是手动设定的，不会自动切换到新版本。'
    }
  },
  verify: {
    running: '正在校验 {version}',
    progress: '{done} / {total}',
    passed: '{version} 校验通过，{total} 个文件全部一致',
    cancelled: '{version} 的校验已取消',
    failed: '{version} 校验未通过',
    mismatched: '内容不一致：{count}',
    missing: '缺失：{count}',
    truncated: '每类最多列出 50 个文件'
  },
  empty: {
    title: '没有找到开发包',
    desc: '开发包由 MC Studio 下载。下载完成后点“重新扫描”，或添加开发包所在的目录。'
  },
  unsupported: {
    title: '当前系统不支持',
    desc: '开发包是 Windows 程序，只能在 Windows 上检测与使用。'
  },
  messages: {
    defaultSet: '已将 {version} 设为默认',
    defaultReset: '已恢复自动选择',
    dirRemoved: '已移出列表，目录中的文件不受影响',
    argsSaved: '已保存启动参数',
    launched: '已启动开发包 {version}',
    studioOpened: '已打开 MC Studio'
  }
}
