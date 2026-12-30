# 编辑器平台（Studio Editor）

> 状态：生效 · 更新：2026-12-28
>
> 决策见 [ADR-0028](../project/decisions/0028-studio-editor-platform.md)、[ADR-0030](../project/decisions/0030-mcp-scoped-routing.md)、[ADR-0033](../project/decisions/0033-plugin-system.md)。

工作台内置的可扩展本地资产编辑器，默认完全脱离开发包（MODPC）离线运行。当前已实现 **JSON UI** 与 **模型与动作（`model_anim`）** 两个内置编辑域（`StudioEditorKind`），并通过编辑器插件槽位支持已启用插件扩展自定义编辑域（`editorDomains`）与四区停靠面板标签（`DockPanel`）。

各子域的详细设计拆分为三篇专题文档：

- [JSON UI 编辑域与离线引擎](studio-editor-json-ui.md)：`@etrnex-studio/jsonui-engine`、`ResourcePackStack`、独立工作进程、高 DPR 画布、命中与预览、MCP `studio_ui` 与 HTML 视觉设计稿沙箱。
- [模型、动作与纹理编辑域](studio-editor-model-anim.md)：`AssetPackResolver`、`@workbench/mc-model-anim-engine`、Auto-Rig / IK / DQS / Rapier3D 物理、WebGL2 渲染管线、时间轴与音画同步、预览载体、双向 RPC 桥与 MCP `studio_anim`。
- [多编辑域 Agent 协同与 ACP 对话](studio-editor-agent.md)：`EditorAgentAdapter`、窗口级常驻 `AgentChatPanel`、分页会话隔离、权限模式与图文草稿对比闭环。

## 1. 入口与多窗口模型

- **入口**：位于项目详情页页头「启动编辑」与项目右侧检查器「启动编辑」（「打开文件夹」与「绑定平台 / 发布」收进各自的 `⋯` 展开菜单）。
- **多窗口合页与分页**：
  - 每个编辑器窗口加载 `#/tools/editor?window=<windowId>`，不带 `AppShell` 与平台账号会话。
  - 主进程 `modules/studio-editor` 按子领域划分为 `windows/`（多窗口注册表 `windows.registry.ts` 与同项目合页分页 `windows.ops.ts`）、`sessions/`（文本与二进制 + sidecar 会话表、双预算撤销栈 `sessions.registry.ts` 与渲染双向 RPC 桥 `sessions.rpc.ts`）、`mockup/`（HTML 设计稿净化与 `<mc-control>` 合成）与 `assets/`（统一包对象分类扫描、`AssetPackResolver`、字库贴图与异步 PNG 编码）。
  - 任一标签页可一键分页至新独立窗口，也可在同项目窗口之间合页，文本与二进制像素编辑脏状态、sidecar 修改与撤销历史全程保留。

## 2. 编辑域、四区停靠布局与文件路由

- **编辑域切换**：顶部 `EditorDomainBar` 在内置域（`JSON UI`、`模型与动作`）以及插件贡献的自定义域（`pluginDomains`，由 `pluginDomainKey` 生成 `plugin:<pluginId>:<id>`）之间切换，并控制左/下/右停靠区显隐与一键重置布局。切至插件域时在 `EditorWindowView` 主区挂载 `PluginEditorHost`，透传 `projectId` 与 `activeFilePath`。
- **四区可拖拽停靠布局**：
  - 工作区划分 `leftTop` / `leftBottom` / `bottom` / `right` 四个槽位（`useDockLayout` 与 `useModelAnimDockLayout` 按域隔离 `localStorage` 持久化键），支持标题栏跨区拖拽换位、`DockSplitter` 实时调整尺寸，并在底部统一挂载 `28px` 状态栏。
  - `JSON UI` 默认挂载节点树、控件库、开发资源与诊断抽屉、属性编辑器；`模型与动作` 使用 `v3` 默认尺寸（`leftWidth: 276` / `leftTopRatio: 0.56` / `bottomHeight: 244` / `rightWidth: 344`），挂载大纲、贴图与 UV 检视、时间轴、属性与展示模式；其中 `timeline` 在 `model` 子模式下默认折起，切至 `animation` 自动展开（若用户手动切换或重置布局则尊重会话级人工覆盖）。
- **插件停靠标签与实时刷新**：`EditorWindowView` 通过 `STUDIO_PLUGIN_SLOTS_KEY` 向各域 `DockSlot` 注入 `pluginDockPanels`，由 `PluginDockTabs` 提供内置与插件面板标签切换；主进程在 `plugins:changed` 触发时调用 `refreshPluginSlots()`，向所有已打开编辑器窗口推送更新后的 `studio-editor:window-changed`。
- **开发资源工作区与文件路由**：
  - 无打开标签页时默认展示全窗口开发资源工作区（按类型/目录双视图、网格虚拟滚动、右键菜单），复用 `@workbench/workspace-core` 的 `collectTree` 与打包跳过规则（`isPackageSkipped`）。
  - `assets.scan.ts` 结合 `project.packs` 判定每个 `ProjectAssetEntry` 的包上下文与语义类别，驱动统一打开路由：
    - 资源包 `ui/*.json`（排除 `_ui_defs.json` 与 `_global_variables.json`）→ `jsonui` 会话；
    - 模型（`models/` / `.geo.json`）、动作（`animations/` / `.animation.json`）、动画控制器（`animation_controllers/`）、实体（`entity/` / `.entity.json`）、附着物（`attachables/`）与 `.bbmodel` → `model_anim` 会话；
    - 贴图（`.png` / `.tga` / `.jpg` / `.jpeg`）与纹理元数据（`textures/**/ui/*.json`、`.texture_set.json`、`flipbook_textures.json`、`*.png.mcmeta`）→ `TextureInspectorView` 检视与基础像素编辑视图。

## 3. 并发安全边界

- **会话与撤销栈隔离**：编辑会话以规范化文件路径为唯一键，独立持有 `CommandHistory` 与串行写队列；区分 `payloadKind: 'text' | 'binary'`（二进制贴图以 `Uint8Array` 与伴随 `sidecarText` 共同纳入独立字节预算撤销栈），`isSessionDirty` 与外部变更检查均按 `payloadKind` 精确比对。
- **域守卫与串行化**：`studio-editor.service.ts` 对 `jsonui` 与 `model-*`/`texture-*`/`anim-*` 路由实施显式 `session.kind` 守卫（域不匹配返回 `editor_session_kind_mismatch`）；所有写操作、草稿应用/丢弃、检查点与校验写盘按 `tabId` 经 `ctx.sessions.serial` 串行排队，离屏截图前短暂取锁保证读一致性；MCP `studio_ui_sessions` 与 `studio_anim_sessions` 按各自 `session.kind` 严格过滤。
- **二进制传输与无协议面扩张**：渲染帧、贴图、字库图集与字体均以独立切片的 `Uint8Array` 经 IPC 结构化克隆传输，不扩张 `app://renderer/` 自定义协议面；编辑器交互渲染与 MCP 检验默认传 `skipRaster: true` 跳过多余 2x 光栅回传，字体按需懒加载并在窗口内跨页签复用。
- **文件监听**：按项目独立注册与释放，自身原子写回短暂静音，忽略打包跳过路径，并在提示外部变更前比对磁盘内容与内存基线，避免只读扫描误报。

## 4. 跨版本架构与 Java 侧可分叉性

尽管 1.0 阶段的产品交付与平台界面聚焦基岩版（[ADR-0008](../project/decisions/0008-bedrock-only-before-1-0.md)），编辑器平台及其下层离线/3D 引擎遵循**跨版本中立、可向 Java 侧分叉（fork）**的设计约束：

- **核心 IR 与格式编解码分离**：场景图、几何体、UV、材质、动画关键帧、曲线插值、IK 与物理求解等公共内核面向版本中立的中间表示（IR）实现，不硬编码基岩版坐标系、欧拉角序、旋转限制或目录结构。
- **能力声明表驱动（Format Profile）**：基岩版与 Java 版的规则差异（网格中心对齐、Box UV / Per-Face UV、旋转限位与 `rescale`、`cullface`/`tintindex`/顶点 AO、`display` 槽位、`.mcmeta`/flipbook、Molang、目录布局等）收口为声明式格式能力配置与可插拔编解码器（Codec）。
- **保留通用能力槽位**：编辑器窗口外壳、多模态资产加载接口、模型/动作核心引擎及渲染着色器保留对 Java 侧格式的适配能力，后续向 Java 侧分叉时无需重写公共引擎层。
