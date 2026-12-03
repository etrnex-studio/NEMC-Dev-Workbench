# 编辑器平台（Studio Editor）

> 状态：生效 · 更新：2026-12-03
>
> 决策见 [ADR-0028](../project/decisions/0028-studio-editor-platform.md)。

工作台内置的可扩展本地资产编辑器，默认完全脱离开发包（MODPC）离线运行。首批实现 **JSON UI Design**，底层预留统一插件槽位以便后续接入特效、地图等编辑器。

## 1. 入口与多窗口模型

- **入口**：位于项目功能内——项目详情页页头「启动编辑」与项目右侧检查器「启动编辑」（原「打开文件夹」与「绑定平台 / 发布」移入各自的 `⋯` 展开菜单）。
- **多窗口合页 + 分页**：
  - 每个编辑器窗口加载 `#/tools/editor?window=<windowId>`，不带 `AppShell` 与平台账号会话；
  - 主进程 `modules/studio-editor` 按子领域划分为 `windows/`（多窗口注册表 `windows.registry.ts` 与同项目合页分页 `windows.ops.ts`）、`sessions/`（会话表与撤销栈 `sessions.registry.ts`、状态与草稿/节点预览/源控件穿透）、`mockup/`（HTML 设计稿净化与 `<mc-control>` 合成）与 `assets/`（资产扫描、字库贴图与异步 PNG 编码）；
  - 任一标签页可一键分页至新独立窗口，也可在同项目窗口之间合页，脏状态与撤销历史全程保留。
- **编辑域 + 四区可交互拖拽停靠布局**：
  - 顶部 `EditorDomainBar` 负责按真实已实现编辑域切换（当前为 `JSON UI`）并控制左/下/右停靠区显隐与一键重置布局；
  - 工作区划分 `leftTop` / `leftBottom` / `bottom` / `right` 四个可停靠槽位（默认挂载节点树、控件库、开发资源与诊断抽屉、属性编辑器），支持标题栏跨区拖拽换位、`DockSplitter` 实时调整尺寸与 `localStorage` 持久化；控件库支持点击或拖拽至画布/节点树创建控件，点击画布或节点树空白处可取消当前节点选中；
  - 无打开标签页时默认展示全窗口 **开发资源工作区**（按类型 / 按目录浏览、搜索、右键操作），不再锁定在 JSON UI 专有启动页；顶部 `+` 与工具栏「新建」打开分类二级新建向导（含模板分类、搜索、详情说明与命名预览），支持创建空白面板/基类画布/弹窗 UI 及项目配置、脚本文件；
  - 项目文件列表复用 `@workbench/workspace-core` 的 `collectTree` 与打包跳过规则（`isPackageSkipped`），不重复维护忽略名单；支持按类型 / 按目录双视图浏览与网格虚拟滚动（仅渲染视口附近卡片），所有文件支持右键菜单（在编辑器中打开、用默认程序打开、在文件管理器中显示、复制相对路径/纹理路径）；仅将资源包 `ui/` 目录内的 JSON 识别为界面文件，避免 `textures/**/ui/*.json` 九宫格纹理元数据误判。

## 2. 进程隔离与离线引擎

- `@etrnex-studio/jsonui-engine`（独立维护的外部 npm 包）：纯 Node/TypeScript 引擎，不依赖 Electron 与原生 `.node` 模块。提供：
  - **统一模拟资源包加载器（`ResourcePackStack`）**：按真实基岩版/MODPC 叠层优先级（`vanilla_base` → `vanilla` → `vanilla_1.x` → 辅助包 → `vanilla_netease` → `vanilla_netease_editor` → 项目其余资源包 → 当前资源包）统一解析 UI 模板、贴图与独立九宫格 sidecar、字体、Unicode 图集与 `.lang` 本地化；
  - JSONC 解析与 Span 保留式局部改写；
  - `@` 继承展开（深度合并 `property_bag`、串联 `variables[]` 与 `modifications[]`、支持 `"child@$var"` 变量动态引用子控件及 `ns:ctrl` / `ns.ctrl` 两种命名空间分隔写法）、分层 `$variables` 条件求值（含四则运算、比较与字符串减法）、两趟跨控件 `view` 绑定求解（支持 `source_control_name` 与 `resolve_sibling_scope`）、桌面端默认绑定状态表与 `.lang` 注释清洗、Bedrock 布局（含 `%x`/`%y`/`%sm`/`%c`/`%cm`/`fill`）与 `image` `fill`/`keep_ratio` 真实模拟；
  - 2x RGBA 光栅化（缩小采用预乘 Alpha 面积盒滤波保细线、放大保持像素最近邻，离线截图支持 `includeHeadlessLabels` 将图集文字直接光栅化入 PNG）与逻辑坐标 Z 序绘制清单 `drawOps`（`image` / `gradient` / `label`，图像绘制项统一以自身包围盒叠加父级裁剪与 `clip_ratio` 裁剪并支持 `tiled_scale`）、结构化 `SceneSnapshot`（节点包围盒、层级、锚点、源码溯源元数据 `sourceFile`/`sourcePath`/`sourceWritable`/`templateFile`/`templateWritable`、含 `fontType`/`fontScale`/`linePadding` 及保留 `§` 格式码的标签绘制清单、`default` 尺寸度量对齐基岩版 `10` 单位行高 / `8` 单位全角字宽与 `font_size` 乘数、诊断）；纹理与精灵缓存均按字节上限 LRU 淘汰，着色/透明度融合在单趟裁剪粘贴中完成且对视口外控件提前裁剪；仅对可真实 2D 绘制的 `gradient_renderer` 渲染渐变，不对纸娃娃、物品渲染或无贴图控件绘制假占位图；控件库 19 类原生控件优先继承原版 `@common.*` / `@common_buttons.*` / `@common_toggles.*` / `@common_selection_wheels.*` 模板与原版贴图；每个界面文件顶层最多允许一个 `screen`（基类画布与普通画布共用 `type: "screen"`，支持直接及间接继承链如 `@common.inventory_screen_common` 的基类画布识别，并通过 `needInheritBaseScreen` 伪属性切换 `@common.base_screen` 继承引用），支持包含顶层控件在内的完整删除、复制、剪切、粘贴与副本操作（及 `Delete`/`Ctrl+C/X/V/D` 快捷键与节点树右键菜单，任意节点含只读节点均支持一键「复制节点路径」并自动去除最顶层根节点），向仅含只读继承子级的控件添加子控件时改由 `modifications`（`insert_back`）或 `$screen_content` 挂载面板追加，不覆写原模板子级；视口采用真实设备分辨率预设（1080p / 2K / 720p / 手机 19.5:9 / 手机 20:9 / 弹窗）配合基岩版 **GUI 标度修正（`-2 ~ +2`，默认 `0`）** 换算原生 UI 单位坐标系，窗口自适应倍率与用户缩放倍率（默认 `100%`）完全解耦；前端画布将 backing store 1:1 锁定至 `round(cssSize × DPR)` 并配合 `image-rendering: pixelated` 消除合成器重采样模糊：优先按 `drawOps` 真实 Z 序从经 `studio-editor:textures` 缓存的**原始分辨率贴图**像素对齐直出（放大直出锐利点阵、高分贴图缩小与着色走 LRU 精确盒覆盖缓存，彻底跳过 2x 中间压扁），未就绪帧平滑回退至锐利盒覆盖重采样；文字采用 **LRU 离屏图片化缓存（`label-bitmap-cache.ts`）**，在缩放无关参考坐标系完成折行后，通过真实像素墨水边界扫描校准基岩版 `10` 单位行盒垂直居中（消除跨平台 WebView 基线偏移），按 1:1 整数像素直贴画布；配合按边框尺寸防抖的 `ResizeObserver` 自适应缩放，手机视口支持按当前 GUI 标度换算的圆角异形屏/底部安全区模拟并与 `common.base_screen` 安全区联动；单击复合继承控件时优先选中可编辑顶层节点（双击沿两级命中栈逐层穿透），画布命中按 `clip` 裁剪过滤、贴图 Alpha 透明穿透与「可见实控优先于透明布局容器」两级梯队排序，已聚焦大容器/父控件不再锁死内部子控件（仅保留边框拖拽与叶子控件后台拖拽优先），右键重叠区域弹出每页最多 10 项、底部翻页的图层选择菜单，悬停行联动画布虚线框高亮并直接复用节点树的 `JsonUiNodeHoverPreview`（共享同一预览缓存与渲染宿主，不另建渲染线程）；默认与 `unicode`/`rune` 字体经 `ResourcePackStack` 按需读取 `default8.png`/`ascii_sga.png`/`glyph_XX.png` 图集（非整数/缩小自动平滑防断笔、整数放大保持点阵锐利），`smooth` 及自定义 TTF 经浏览器 `FontFace` 动态加载；节点树默认全收起，合并展开后的只读继承/网格子节点并以琥珀色标识，悬停停顿后在侧边弹出独立节点预览卡（`JsonUiNodeHoverPreview`，经 `studio-editor:jsonui-node-preview` 跳过 2x 光栅单独渲染目标节点子树 DrawList，支持隐藏节点与非当前画布顶层模板预览并附尺寸/坐标/层级与省略路径，光标离开行时立即销毁），点击画布任一节点仅自动展开其祖先链并滚动定位；选中只读继承节点时，属性编辑器提供工作台统一风格的「跳转到源控件 ▾」与「就地穿透编辑 ▾」双作用域下拉按钮（支持父控件源与当前控件源，穿透编辑经 `dirtyDocs` 实时覆盖当前预览并在保存时直接写回源控件文件）；界面控件尺寸与字号严格对齐工作台设计系统（`size="small"` 与 ≥12px/13px 字号）。
- `main/workers/editor-worker.ts`：独立打包入口，经 `electron.utilityProcess.fork()` 启动（兼容 `runAsNode: false`），配置旧生代堆上限（`--max-old-space-size=256`），只读基座 UI 按 `namespace` 建轻量路径索引并在首次引用时懒加载（单活项目资源包缓存、`UiIndex.defCache` 按 LRU 上限淘汰），超时自动重启、并发队列上限防护，并在所有编辑器窗口关闭后空闲 30 秒自动回收子进程、下次按需重启。
- 基座 UI 资产只在运行时只读读取本机开发包 `data/resource_packs/vanilla*` 或 `BEDROCK_SAMPLES`，不打进安装包。

## 3. 并发安全边界

- 编辑会话以规范化文件路径为唯一键，每个会话独立持有 `CommandHistory` 与串行写队列，多项目、多标签同时编辑互不干扰；
- 渲染帧以 `Uint8Array`（离线截图/草稿预览为 2x RGBA 像素字节；贴图、字库图集与字体按独立切片封装避免 Node Buffer 池放大）经 IPC 结构化克隆传输，不扩张 `app://renderer/` 自定义协议面；编辑器交互渲染与 MCP 检验默认传 `skipRaster: true` 跳过多余 2x 像素光栅回传，字体先拉取别名索引再按场景实际 `fontType` 懒加载并在编辑器窗口内跨页签复用；草稿对比预览（`draft-preview`）启用 `includeHeadlessLabels: true` 保证对比图完整呈现文字并附带 `baseChanged` 冲突标记；
- 文件监听按项目独立注册与释放，自身原子写回短暂静音，忽略 `workspace-core` 打包跳过路径，并在触发外部变更提示前比对磁盘文本与内存基线，避免打开项目或外部只读扫描导致误报。
- **Agent 内存协同接口（MCP `studio_ui` 分组）**：`studio-editor` 暴露 `list-sessions`、`design-assets`（异步扫描 `ResourcePackStack` 内合法的 `pack://textures/...` 与控件 `ref`）、`mockup-upsert/list/get/delete`（零脚本 HTML/CSS/SVG 视觉设计稿沙箱编译：固定点循环剥离危险标签、拦截 `/` 属性分隔与 `</style>` / `image-set` / 反斜杠 CSS 逃逸、注入零权限 CSP，通过 `ResourcePackStack` 异步按大小校验内联 `pack://` 贴图，通过离线引擎把 `<mc-control>` 合成真实 PNG 预览，单会话最多保留 12 份且不写入历史文件）、`jsonui-mutate` / `jsonui-batch`（采用扁平 JSON Schema，无 `oneOf`/`propertyNames`，`setProps` 传 `null` 删除属性；默认写入与当前画布隔离的内存草稿槽位 `target: "draft"`，支持原子批量回滚，不打扰当前画布与磁盘）、`draft-preview` / `draft-apply` / `draft-discard`（双边渲染带真实文字的 live vs draft 截图与结构差异、检测手动改动冲突后一键原子应用并记入 1 步撤销或丢弃提案）、`checkpoint-create/list/restore`（命名会话快照与可撤销回滚）与 `jsonui-screenshot`（异步无依赖 RGBA→PNG 离线截图，支持 `target: "draft"` 验收草稿），所有经 MCP 触发的会话变更通过 `studio-editor:scene-changed` / `studio-editor:mockup-changed` 事件同步到打开的编辑器窗口。
- **窗口级持久化跨编辑域 ACP 对话面板与多页签/多窗口协同闭环**：编辑器窗口顶栏提供「Agent 协同」开关，右侧支持拖拽调宽（`DockSplitter`）的窗口级常驻 `AgentChatPanel`（经 `createWindowAgentAdapter` 代理窗口级与当前焦点页签能力，切换或关闭标签页及收起再展开面板时均保留草稿、引用上下文与热 CLI 连接不重置）；所有草稿应用/丢弃/对比、设计稿预览/删除/落地与节点跳转均按消息/设计稿固化的 `tabId` 精确寻址（不再误操作当前活跃页签）；同项目分页至独立窗口时主进程维护活跃对话占用表并广播 `agent-chat:history-changed`，新窗口自动避开已占用会话以新对话启动，避免双窗互相覆盖历史与竞争同一远端 `acpSessionId`；主进程 `agent-chat:event` 按窗口定向推送；面板内划选文本或按 `Ctrl+C` 不被画布快捷键拦截并提供每条消息快捷复制；本机 MCP 未运行时顶部提示并提供一键开启并重连；选定 CLI 自动连接并支持 `session/load` 续聊、流式正文/思考与历史全量脱敏（`agent-chat-history.json`，不含机密与大图二进制）；当 ACP CLI 原生提供 `mode` 配置项时统一以原生执行模式作为唯一权限入口（保留 CLI 原始字段名并辅以客户端「完全放行」开关），未提供时降级显示三档客户端鉴权策略（`auto_safe` 仅自动放行只读操作并拒绝回落到 `allow_always`）；内置模型/推理深度切换、`/` 斜杠命令补全与上下文用量指示；正文采用 `markdown-it`（`html: false`）安全渲染，支持 `file:///` 文件跳转、UI 节点路径点击定位与安全外链，思考过程与工具调用默认折叠并在定高滚动区内浏览；支持视觉设计稿内联卡片（`AgentMockupCard`，`iframe sandbox=""`）、顶栏设计稿快捷入口与可放大/平移缩放的大图审查弹窗（`AgentMockupViewerModal`：按设计稿所属 `tabId` 拉取 A/B 方案列表、Ctrl+滚轮缩放与拖拽平移、像素网格/安全区参考、引用信息与安全告警侧栏、一键「按此稿生成 JSON UI 草稿」）；节点树支持拖拽重排/换父级（禁止将画布拖入子控件）与拖入对话区引用，开发资源抽屉支持将任意项目文件拖拽或右键「发给 Agent」附入上下文，并提供画布截屏/框选（`R`）、带文字的草稿提案前后对比（卷帘/并排/像素差异、可放大平移缩放）与一键应用/丢弃/撤回。
