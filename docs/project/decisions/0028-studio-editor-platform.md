# ADR-0028 编辑器平台（多窗口合页分页）与首批 JSON UI Design

- 状态：已接受
- 日期：2026-12-01
- 决策者：项目所有者决定引入脱离开发包客户端的可视化编辑器，首批落地 JSON UI Design，采用多窗口浏览器式合页与分页管理，入口放在项目功能内；方案由 Agent 细化并按工程规范实现

## 背景

1. 工作台已覆盖本地项目、Git、模拟审查、MCDK 开发测试、MCP 服务与开发者平台发布，缺少创作态的可视化编辑能力。
2. 基岩版 JSON UI 手写成本高，直接依赖运行中的开发包（MODPC）做界面排版反馈慢，且无法在非 Windows 环境或未装开发包时使用。
3. 后续可能扩展特效（VFX）、地图（Map）等其他编辑器，需要统一的窗口外壳与插件化扩展槽，避免每种编辑器各写一套窗口与会话逻辑。
4. 现有 `modules/webapp/editor` 与 `shared/ipc/areas/editor.ts` 已用于开发者平台组件编辑页，新编辑器体系必须独立命名避免冲突。

## 决策

1. **命名与模块边界**：全链路统一命名为 **`studio-editor`**（主进程 `modules/studio-editor`、IPC 区 `studio-editor:*`、渲染进程 `features/studio-editor`、工具窗口路由 `/tools/editor`）。
2. **浏览器式合页 + 分页多窗口模型**：
   - 编辑器运行在独立系统窗口（`/tools/editor?window=<windowId>`），复用 `tool-window.ts` 与 `App.vue` 的无外壳模式；
   - 主进程 `modules/studio-editor` 持有全部会话状态（`sessions`）、跨窗口撤销栈（`history`）与窗口标签编排（`windows`），窗口本身只是无状态视图壳；
   - 任一标签页可一键分页至新独立窗口，也可合页回任意已有编辑器窗口，迁移过程不丢脏状态与撤销历史。
3. **默认脱离 MODPC 的离线引擎包**：
   - 新增工作区包 `packages/jsonui-engine`（零 Electron / Vue 依赖，纯 JS 依赖均在许可白名单内），承载 JSONC 解析与 Span 保留式改写、受限 HTML/CSS 编译、Bedrock 布局计算、`image` `fill`/`keep_ratio` 真实模拟、4x 光栅化与结构化 `SceneSnapshot` 输出；
   - 渲染进程 `<canvas>` 结合 4x 像素底图与矢量文本/选区层展示，零原生 `.node` 二进制依赖，不破坏 `npmRebuild: false` 与 `onlyLoadAppFromAsar: true`；
   - 引擎运行在 Electron `UtilityProcess`（`workers/editor-worker.ts`，兼容 `runAsNode: false`），常驻只读基座缓存，不阻塞主进程；
   - 基座 UI 资产只在运行时只读读取本机开发包 `data/resource_packs/vanilla*` 或用户配置的 `BEDROCK_SAMPLES`，不把 Mojang 或网易资源打进安装包。
4. **入口收敛在项目功能内**：
   - 不在主侧栏新增一级导航项；
   - 项目详情页页头原本的「打开文件夹」替换为「启动编辑」，「打开文件夹」收入 `⋯` 展开菜单；
   - 项目右侧检查器原本的「绑定平台 / 发布」按钮替换为「启动编辑」，原操作收入 `⋯` 展开菜单。
5. **可编辑节点树与安全写回**：
   - 左侧提供可展开/收起、可筛选、可向容器添加控件（`panel`/`stack_panel`/`image`/`label`/`button`/`grid`）、双击重命名、复制、删除、显隐切换的嵌套节点树；
   - 支持画布点选、Bedrock 锚点连线、拖拽改 `offset`、手柄改 `size` 与属性检查器实时双向编辑；
   - 原生 JSONC 写回按 Span 局部替换，保留注释与键序，外改时经文件监听提示重载。
6. **并发隔离**：全部编辑会话以 `(projectId, canonicalFilePath)` 为唯一键、独立持有命令栈与写队列，支持多项目、多标签并行编辑而互不干扰。

## 后果

- 优点：
  - 日常 UI 编辑零游戏进程依赖，增量重绘在数十毫秒内完成；
  - 合页节省内存、分页适配多屏，未来接入 VFX / Map 等编辑器只需实现贡献插件与引擎适配器；
  - 零原生二进制依赖，Windows 与 Linux CI 均可干净构建。
- 代价：
  - 主进程新增第二打包入口（`editor-worker.ts`）与多窗口定向事件推送逻辑；
  - 字体像素度量与游戏内原生字体存在细微差异，复杂自定义渲染器与实时绑定仍需在游戏内验证。
