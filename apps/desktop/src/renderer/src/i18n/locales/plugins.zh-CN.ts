/** 插件中心与插件宿主的界面文本（简体中文，源语言）。 */
export default {
  intro: '安装与管理工作台插件、沙箱面板与扩展工具',
  runtimeBadge: 'Worker {active} / {max}',
  searchPlaceholder: '搜索插件名称、ID 或说明…',
  searchHints: {
    name: '搜索插件名称…',
    id: '搜索插件 ID…',
    desc: '搜索功能说明…'
  },
  tabs: {
    installed: '已安装 ({n})',
    market: 'GitHub 市场',
    sources: '安装来源'
  },
  actions: {
    refresh: '刷新',
    openWindow: '在独立窗口打开',
    reload: '重载',
    rollback: '回滚上一版本',
    uninstall: '卸载',
    enableNow: '立即启用'
  },
  empty: {
    title: '还没有安装插件',
    desc: '可以从 GitHub 市场浏览插件，或从仓库、压缩包与本地开发目录安装。',
    browseMarket: '浏览 GitHub 市场',
    addSource: '从安装来源导入',
    searchEmpty: '没有匹配的插件'
  },
  attribution: {
    prefix: '插件 - {name}'
  },
  trust: {
    official: '官方',
    verified: '已验签',
    community: '社区',
    local: '本地开发'
  },
  sourceKind: {
    market: 'GitHub 市场',
    github: 'GitHub 仓库',
    archive: '本地压缩包',
    devDir: '本地开发目录'
  },
  tiers: {
    declarative: '声明式',
    worker: '独立 Worker',
    sidecar: '托管 Sidecar'
  },
  risk: {
    low: '低风险',
    medium: '中风险',
    high: '高风险'
  },
  permissionLabels: {
    'testing:packs': '测试启动时附加临时行为包/资源包',
    'testing:mcdk-dll': '向开发测试实例注入原生 MCDK DLL',
    'testing:mcdk-bridge': '调用运行中测试实例的 MCDK 调试工具',
    'testing:mcdk-execute': '在运行中测试实例内执行任意调试代码',
    'testing:window-style': '覆盖测试游戏窗口外观与分辨率设置',
    'testing:options-txt': '在完全隔离测试中临时覆写游戏 options.txt',
    'sidecar:spawn': '启动清单声明的本机 Sidecar 可执行程序',
    'network:github': '访问 GitHub 公开接口或已登录 GitHub 令牌接口',
    'network:http': '发起外部 HTTPS 网络请求',
    'fs:project-read': '只读访问本地项目快照与资源文件',
    'fs:data': '读写插件私有状态与数据目录',
    'mcp:tools': '向工作台 MCP 服务注册自定义工具',
    'editor:slots': '在 Studio 编辑器内注册扩展域与停靠面板',
    'ui:webview': '在受限沙箱中渲染自定义前端界面',
    'platform:read':
      '只读获取开发者平台作品详情、数据、收益、反馈、消息与活动内容 (不含 Cookie 与凭据)',
    'platform:write': '修改开发者平台草稿与配置、上传素材或包体、回复反馈与报名活动',
    'platform:publish':
      '执行提审/撤审、自测、上架、删除远端内容、管理成员权限及保证金/结算等不可逆操作'
  },
  states: {
    discovered: '已发现',
    invalid: '无效包',
    incompatible: '不兼容',
    staged: '已暂存',
    pending_consent: '待确认',
    installed_disabled: '已禁用',
    enabled_dormant: '已启用 (休眠)',
    activating: '激活中',
    active: '运行中',
    deactivating: '停用中',
    upgrading: '升级中',
    faulted: '异常停止'
  },
  tasks: {
    runningCount: '{n} 个任务进行中',
    failedCount: '{n} 个任务失败',
    percent: '{pct}%',
    popoverTitle: '插件任务队列',
    noDetail: '正在处理',
    openPanel: '打开插件面板',
    cancel: '取消任务',
    dismiss: '关闭提示',
    clearFailed: '清空失败',
    status: {
      running: '进行中',
      completed: '已完成',
      failed: '失败',
      cancelled: '已取消'
    }
  },
  logTail: {
    title: '运行输出',
    follow: '自动跟随最新日志',
    pauseFollow: '暂停自动跟随',
    copy: '复制日志',
    copied: '已复制 {n} 行日志',
    clear: '清空视图',
    empty: '暂无日志输出'
  },
  mediaPreview: {
    empty: '暂无可预览的媒体资源',
    failed: '媒体加载失败'
  },
  declarative: {
    submit: '提交',
    fieldRequired: '请填写「{label}」',
    loadFailed: '无法加载插件视图',
    renderError: '插件视图返回错误',
    emptyTitle: '插件暂未提供视图内容',
    emptyDesc: '请通过插件操作或刷新触发视图更新。'
  },
  sandbox: {
    invalidUrlTitle: '沙箱页面地址无效',
    invalidUrlDesc: '沙箱视图必须指向当前插件自身的受限协议路径。'
  },
  market: {
    fetchedAt: '索引更新时间：{time}',
    stale: '离线缓存',
    staleTitle: '当前展示缓存索引',
    staleDesc: '暂时无法连接 GitHub 获取最新索引，已回退显示本地缓存列表。',
    refresh: '刷新市场索引',
    emptyTitle: '市场索引暂无条目',
    emptyDesc: '请稍后刷新，或通过“安装来源”直接输入 GitHub 仓库。',
    install: '安装',
    upgrade: '升级',
    reinstall: '重新安装',
    installedVer: '已安装 {ver}'
  },
  sources: {
    github: {
      title: 'GitHub 仓库直连',
      desc: '输入仓库标识 (owner/repo)，自动解析 Release 资产并校验 SHA256。',
      repoPlaceholder: '例如：etrnex-studio/NEMC-Cinema',
      tagPlaceholder: '可选标签 (留空取最新 Release)',
      action: '检查并预览安装'
    },
    archive: {
      title: '本地插件压缩包',
      desc: '选择本地 .nwplugin 或 .zip 压缩包，校验清单后安装到本地插件库。',
      action: '选择压缩包'
    },
    devDir: {
      title: '本地开发目录',
      desc: '直接链接本地目录，免复制文件，改完代码可一键重载。',
      action: '选择开发目录'
    }
  },
  install: {
    title: '安装插件',
    upgradeTitle: '升级插件',
    incompatibleTitle: '插件与当前环境不兼容',
    incompatibleDesc: '请检查插件要求的 API 版本、工作台版本或平台约束。',
    compatWarningsTitle: '环境版本提醒',
    highRiskTitle: '包含高风险能力声明',
    highRiskDesc: '该插件声明了高权限能力，请确认来源可信后再授权启用。',
    riskMcdkDll: '将向开发测试实例注入原生 MCDK DLL。',
    riskSidecar: '允许启动清单声明的本机 Sidecar 可执行程序。',
    riskExecuteCode: '允许向运行中的游戏测试实例注入并执行调试代码。',
    riskPlatformWrite:
      '允许修改开发者平台草稿与配置、上传资源包/图片/视频、回复玩家反馈及报名活动。',
    riskPlatformPublish:
      '允许执行提交/撤销审核、自测、上架、删除远端作品、管理协作成员或发起结算与保证金等不可逆高危操作。',
    source: '来源',
    sha256: 'SHA256',
    permissionsTitle: '申请权限',
    noPermissions: '未申请额外权限',
    newlyAdded: '新增权限',
    versionUpgrade: '{from} -> {to}',
    installOnly: '仅安装暂不启用',
    installAndEnable: '确认安装并启用'
  },
  detail: {
    pickPrompt: '从左侧选择一个插件查看详情或运行面板',
    author: '作者',
    unknown: '未知',
    tier: '运行层级',
    id: '插件 ID',
    sourceKind: '安装来源',
    devPath: '开发目录',
    memoryLimit: '内存上限',
    memoryMb: '{mb} MB',
    workerPid: 'Worker PID',
    previousVersion: '可回滚版本',
    workbenchRange: '要求工作台版本',
    pluginApiRange: '要求契约版本',
    commands: '插件命令',
    permissions: '权限管理',
    permissionsSummary: '已授权 {granted} / {total}',
    permissionPending: '待授权',
    permissionObsolete: '清单已移除',
    grantAllPermissions: '全部授权',
    revokeAllPermissions: '全部撤销',
    cleanObsoletePermissions: '清理旧权限',
    pendingPermissionsTitle: '插件新增了未授权权限',
    pendingPermissionsDesc:
      '该插件清单声明了 {n} 项尚未授权的权限，可在「概览与权限」中按需开启或调整。',
    mcpTools: 'MCP 扩展工具',
    incompatibleTitle: '插件与当前工作台版本不兼容',
    compatWarningsTitle: '环境版本提醒',
    faultTitle: '插件运行异常',
    faultFallback: '插件激活超时或多次异常退出，可尝试重新启用或回滚上一版本。',
    disabledPanelTitle: '插件当前处于禁用状态',
    disabledPanelDesc: '启用后即可显示插件面板。',
    tabs: {
      panel: '面板',
      overview: '概览与权限',
      logs: '日志'
    }
  },
  uninstall: {
    title: '卸载插件',
    confirm: '确认卸载插件「{name}」？卸载前会先停止运行中的 Worker 与 Sidecar。',
    removeData: '同时删除插件私有数据目录'
  },
  toast: {
    installedAndEnabled: '插件已安装并启用',
    installed: '插件已安装 (暂未启用)',
    enabled: '插件已启用',
    disabled: '插件已禁用',
    reloaded: '插件已重载',
    permissionsUpdated: '插件权限已更新',
    rolledBack: '已回滚到上一版本',
    uninstalled: '插件已卸载',
    commandRan: '命令已执行'
  },
  toolWindow: {
    title: '插件工具窗口'
  },
  sidebarPage: {
    unavailableTitle: '插件页面不可用',
    unavailableDesc: '对应插件已禁用、未安装或未提供该侧栏视图。',
    backToHub: '前往插件中心'
  },
  projectBridge: {
    permissionDeniedTitle: '缺少项目读取权限',
    permissionDeniedDesc: '该插件尚未获得 fs:project-read 权限，无法读取工作台项目或资产列表。',
    projectMissing: '找不到指定项目 ({projectId})'
  },
  projectPicker: {
    placeholder: '选择工作台项目…',
    empty: '暂无可用项目'
  },
  projectCard: {
    version: 'v{version}',
    packBehavior: '行为包',
    packResource: '资源包',
    noPacks: '无包目录',
    action: '打开'
  },
  assetGrid: {
    allCategories: '全部',
    searchPlaceholder: '搜索文件名或相对路径…',
    emptyTitle: '暂无匹配的项目资产',
    emptyDesc: '请调整分类筛选或关键词后重试。',
    count: '{n} 项资产',
    packBehavior: '行为包',
    packResource: '资源包',
    packProject: '项目',
    categories: {
      textures: '贴图',
      models: '模型',
      animations: '动画',
      ui: '界面',
      entities: '实体',
      items: '物品',
      blocks: '方块',
      scripts: '脚本',
      packs: '包清单',
      other: '其他'
    }
  }
}
