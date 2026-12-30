# 编辑器平台：JSON UI 编辑域与离线引擎

> 状态：生效 · 更新：2026-12-28
>
> 总览与并发边界见 [编辑器平台](studio-editor.md)，组件清单见 [编辑器平台组件规范](../ui/studio-editor-components.md)。

## 1. 离线引擎与独立工作进程

- **纯离线引擎 `@etrnex-studio/jsonui-engine`**：纯 Node/TypeScript 引擎，不依赖 Electron 与原生 `.node` 模块：
  - **统一模拟资源包加载器（`ResourcePackStack`）**：按真实基岩版/MODPC 叠层优先级（`vanilla_base` → `vanilla` → `vanilla_1.x` → 辅助包 → `vanilla_netease` → `vanilla_netease_editor` → 项目其余资源包 → 当前资源包）统一解析 UI 模板、贴图与独立九宫格 sidecar、字体、Unicode 图集与 `.lang` 本地化。
  - **保序解析与继承求解**：支持 JSONC Span 保留式局部改写、`@` 继承展开（深度合并 `property_bag`、串联 `variables[]` 与 `modifications[]`、`"child@$var"` 动态子控件引用、`ns:ctrl` / `ns.ctrl` 命名空间分隔）、分层 `$variables` 条件求值（含四则运算、比较与字符串减法）、两趟跨控件 `view` 绑定求解（`source_control_name` 与 `resolve_sibling_scope`）、桌面端默认绑定表、`.lang` 注释清洗、Bedrock 布局（`%x`/`%y`/`%sm`/`%c`/`%cm`/`fill`）与 `image` `fill`/`keep_ratio` 模拟。
  - **绘制清单与 `SceneSnapshot`**：支持 2x RGBA 光栅化（缩小采用预乘 Alpha 面积盒滤波保细线、放大保持最近邻；离线截图经 `includeHeadlessLabels` 直接光栅化图集文字）与逻辑坐标 Z 序 `drawOps`（`image` / `gradient` / `label`，图像统一叠加父级裁剪与 `clip_ratio` 并支持 `tiled_scale`）；`SceneSnapshot` 包含节点包围盒、层级、锚点、源码溯源元数据（`sourceFile`/`sourcePath`/`sourceWritable`/`templateFile`/`templateWritable`）、含 `§` 格式码与 `default` 基岩版 10 单位行高 / 8 单位全角字宽度量的标签清单与诊断；纹理与精灵缓存均按字节上限 LRU 淘汰，仅对真实 2D `gradient_renderer` 绘制渐变，不画假占位图。
- **工作进程 `main/workers/editor-worker.ts`**：独立打包入口，经 `electron.utilityProcess.fork()` 启动（兼容 `runAsNode: false`），限制旧生代堆上限（`--max-old-space-size=256`），基座 UI 按 `namespace` 建轻量索引并懒加载（单活项目缓存 + `UiIndex.defCache` LRU 淘汰），超时自动重启、并发队列上限防护，且所有编辑器窗口关闭后空闲 30 秒自动回收、下次按需重启。基座 UI 资产仅运行时只读读取本机开发包或 `BEDROCK_SAMPLES`，不打进安装包。

## 2. 画布渲染、交互编辑与节点树

- **画布 1:1 高 DPR 直出**：
  - 视口采用真实设备分辨率预设（1080p / 2K / 720p / 手机 19.5:9 / 手机 20:9 / 弹窗）配合基岩版 **GUI 标度修正（`-2 ~ +2`，默认 `0`）** 换算原生 UI 单位坐标系，窗口自适应倍率与用户缩放倍率（默认 `100%`）完全解耦；手机视口模拟圆角异形屏与底部安全区并与 `common.base_screen` 联动。
  - 前端画布将 backing store 1:1 锁定至 `round(cssSize × DPR)` 并配合 `image-rendering: pixelated`：优先按 `drawOps` 真实 Z 序从 `studio-editor:textures` 缓存的原始分辨率贴图像素对齐直出（放大锐利点阵、高分缩小与着色走 LRU 精确盒覆盖缓存），未就绪帧平滑回退。
  - 文字采用 LRU 离屏图片化缓存（`label-bitmap-cache.ts`），在缩放无关参考坐标系完成折行后通过真实像素墨水边界扫描校准基岩版 `10` 单位行盒垂直居中；默认与 `unicode`/`rune` 字体经 `ResourcePackStack` 按需读取图集，`smooth` 及自定义 TTF 经浏览器 `FontFace` 动态加载。
- **命中优先级、图层菜单与预览**：
  - 单击复合继承控件优先选中可编辑顶层节点（双击沿两级命中栈逐层穿透），画布命中按 `clip` 裁剪过滤、贴图 Alpha 透明穿透与「可见实控优先于透明布局容器」两级梯队排序，已聚焦大容器不再锁死内部子控件。
  - 右键重叠区域弹出每页最多 10 项、底部翻页的图层选择菜单，悬停行联动画布虚线框高亮并直接复用节点树的 `JsonUiNodeHoverPreview`（共享同一预览缓存与渲染宿主，经 `studio-editor:jsonui-node-preview` 跳过 2x 光栅单独渲染目标子树 DrawList，光标离开立即销毁）。
- **节点树、控件库与源控件穿透**：
  - 控件库 19 类原生控件优先继承原版 `@common.*` / `@common_buttons.*` / `@common_toggles.*` / `@common_selection_wheels.*` 模板；单文件顶层最多允许一个 `screen`（支持直接与间接继承链识别及 `needInheritBaseScreen` 伪属性）；完整支持删除、复制、剪切、粘贴、副本与一键「复制节点路径」；向仅含只读继承子级的控件追加子控件时改由 `modifications`（`insert_back`）或 `$screen_content` 挂载，不覆写原模板。
  - 节点树默认全收起并以琥珀色标识展开后的只读继承/网格子节点，点击画布节点仅展开其祖先链；选中只读继承节点时，属性编辑器提供「跳转到源控件 ▾」与「就地穿透编辑 ▾」双作用域下拉按钮（穿透编辑经 `dirtyDocs` 实时覆盖预览并在保存时直接写回源文件）。

## 3. MCP `studio_ui` 协同接口与视觉设计稿沙箱

- **资产与结构修改**：暴露 `list-sessions`、`design-assets`（按 `ResourcePackStack` 叠层逐包扫描，优先枚举 `textures/ui` 与 `textures/*/ui`）、`jsonui-mutate` / `jsonui-batch`（扁平 JSON Schema，`setProps` 传 `null` 删除属性；默认写入内存草稿槽 `target: "draft"`，支持原子批量回滚）。
- **草稿、检查点与截图**：提供 `draft-preview`（带 `includeHeadlessLabels: true` 的双边 live vs draft 截图与结构差异、`baseChanged` 冲突标记）、`draft-apply` / `draft-discard`、`checkpoint-create/list/restore` 与 `jsonui-screenshot`（异步无依赖 RGBA→PNG，支持 `target: "draft"`），会话变更经 `studio-editor:scene-changed` / `studio-editor:mockup-changed` 实时同步到窗口。
- **视觉设计稿沙箱（`mockup-upsert/list/get/delete`）**：
  - 零脚本 HTML/CSS/SVG 沙箱编译：固定点循环剥离危险标签、拦截 `/` 属性分隔与 `</style>` / `image-set` / 反斜杠 CSS 逃逸、注入零权限 CSP。
  - 通过 `ResourcePackStack` 异步按大小校验内联 `pack://` 贴图；对 `<mc-control node>` 启用 `isolateNodePath` 孤立透明渲染 + `includeHeadlessLabels` 原生字库光栅 + 合并子树视觉包围盒与 `object-fit: contain` 等比保护，支持 `<mc-control ref>` 与走真实 `.json` 九宫格的 `<mc-control texture="pack://...">`，回传 `naturalWidth/naturalHeight`。
  - 离屏截图对编码后 `data:` URL 设 2MB 上限防护，单会话最多保留 12 份且不写入历史文件。
