# 编辑器平台组件规范（Studio Editor）

> 状态：生效 · 更新：2026-12-28
>
> 本文是 [组件规范](design-system.md) 中 `features/studio-editor/` 域组件的完整登记清单，遵循统一的 Token 体系、动效规范与双阶段门禁。架构与并发边界见 [编辑器平台](../architecture/studio-editor.md)。

## 1. 窗口外壳、停靠布局与资源抽屉

- **组件**：`EditorWindowView`、`EditorTabStrip`、`EditorDomainBar`、`DockPanel`、`DockSplitter`、`StudioAssetDrawer`、`StudioAssetSidebar`、`StudioAssetFileGrid`、`StudioDiagnosticsList`、`StudioCloseConfirmDialog`、`StudioCreateAssetDialog`、`StudioCreateAssetStep2`、`ModelStatusFooter`
- **布局与交互**：
  - 独立系统窗口（`#/tools/editor`），浏览器式多标签栏支持同项目合页与分页、分类二级资产新建向导与顶部编辑域切换条（`EditorDomainBar`，按真实已实现编辑域及插件贡献域注册，不放占位项），提供左/下/右停靠区显隐与一键重置布局。
  - 工作区由四个停靠槽位（左上、左下、底部、右侧）加中央画布组成，相邻区域通过 `DockSplitter` 实时拖拽调整尺寸；每个停靠面板经 `DockPanel` 标题栏拖拽至其他槽位即可交换停靠并按域持久化到本地存储，支持折起与插件停靠标签切换。
  - 底部抽屉展示复用打包索引的项目资源与静态诊断；底部统一挂载 `28px` 状态栏。

## 2. JSON UI 编辑域

- **组件**：`JsonUiEditorView`、`JsonUiActionBar`、`JsonUiDockSlot`、`JsonUiControlPalette`、`JsonUiNodeTree`、`JsonUiNodeRow`、`JsonUiNodeRowOps`、`JsonUiNodeHoverPreview`、`JsonUiCanvas`、`JsonUiPhoneBezel`、`JsonUiCanvasSelection`、`JsonUiCanvasCaptureOverlay`、`JsonUiCanvasLayerMenu`、`JsonUiInspector`、`JsonUiColorField`、`JsonUiInspectorBase`、`JsonUiInspectorBehavior`、`JsonUiInspectorContainer`、`JsonUiInspectorCustom`、`JsonUiInspectorImage`、`JsonUiInspectorReadOnly`、`JsonUiInspectorScreen`、`JsonUiInspectorText`
- **说明**：
  - **节点树与控件库**：嵌套节点树支持控件库点击或拖拽至画布/节点树直接插入，以及子树悬浮预览卡（`JsonUiNodeHoverPreview`）。
  - **离线预览画布**：高 DPR 预览画布含锚点连线、直接拖拽操纵、框选截图、右键图层选择菜单（`JsonUiCanvasLayerMenu`）与手机安全区模拟（`JsonUiPhoneBezel`）。
  - **属性编辑器**：`JsonUiInspector` 按节点类型组合基础/行为/容器/自定义/图像/只读/画布/文本子面板与颜色控件（`JsonUiColorField`）。

## 3. 模型、动作与纹理编辑域

### 3.1 顶栏、横幅与弹窗

- **组件**：`ModelAnimEditorView`、`ModelAnimDockSlot`、`ModelActionBar`、`ModelActionBarEndActions`、`ModelAnimDraftBanner`、`ModelAnimEditorOverlays`、`AnimSaveConfirmDialog`、`ModelExportMenu`、`OpenBlockbenchButton`、`PreviewRigPopover`、`EmptyViewportGuide`、`ModelSpacePopover`、`ModelViewportOptionsPopover`、`ModelAnimOverlayPopover`、`ModelAnimOverlaySection`、`RigIkOverlaySection`、`ModelReferencePopover`、`ModelReferenceContent`
- **说明**：
  - `ModelActionBar` 为 42px 分组顶部工具栏，右侧操作组 `ModelActionBarEndActions` 拆分 `ModelExportMenu` 导出下拉菜单、`OpenBlockbenchButton` 外联、`Agent 协同` 快捷入口与校验保存触发，并集成 `PreviewRigPopover` 预览载体切换器与骨骼匹配诊断折叠清单。
  - `ModelAnimOverlayPopover`（296px 浮层）拆分 `RigIkOverlaySection` 与 `ModelAnimOverlaySection`，控制 3D 运动轨迹、前红后蓝洋葱皮、Draft 叠影开关、移动地面开关、IK 手柄/极向量/关节限位锥、单段弯折预设开关、装配抽屉入口与物理模拟抽屉入口。
  - `ModelAnimDraftBanner` 位于 3D 视口上方，展示草稿摘要与 `baseChanged` 警告并提供叠影切换、视觉对比、丢弃与应用操作；`AnimSaveConfirmDialog`（`AppDialog sm`）展示 Bedrock/Java 规范诊断、待落盘文件清单、可选草稿合并开关与运行中 MCDK `resources` 热重载开关。

### 3.2 3D 视口、大纲、检查器与右锚抽屉

- **组件**：`ModelViewportCanvas`、`ModelOutlinerPanel`、`ModelOutlinerRow`、`ModelInspectorPanel`、`DisplayModeSection`、`InspectorMultiSelectBar`、`InspectorRigSummary`、`InspectorTransformSection`、`InspectorUvSection`、`RigAttachmentsSection`、`InspectorSection`、`Vec3Row`、`RigSetupDrawer`、`RigBendSection`、`RigIkSection`、`RigStanceSection`、`JointLimitEditor`、`PhysicsSimDrawer`、`PhysicsSpaceSection`、`PhysicsTrajectorySection`、`PhysicsSpringSection`
- **说明**：
  - `ModelViewportCanvas` 基于窗口级单 WebGL2 宿主渲染多视口，无几何载体时展示 `EmptyViewportGuide` 浮层引导卡片，活跃分屏使用主色描边与 `--nw-cyan` 虚线框选；洋葱皮、`draft-ghost-overlay` 与 `physics-ghost-overlay` 均以 `renderOrder: -1, depthWrite: false` 渲染；运动轨迹以 `depthTest: true` 渲染且不遮挡 `renderOrder: 999` 主变换 Gizmo；`ik-rig-overlay` 以 `renderOrder: 945–950` 渲染双向对比色 IK 末端球环、极向量菱形线与关节限位锥，展示模式或离屏导出时自动隐藏。
  - `ModelOutlinerPanel` 支持可折叠层级与只读预览守卫；`ModelInspectorPanel` 采用自适应 96px 标签栅格，含多选批处理、骨架摘要、骨骼/定位点附着挂件区与 9 槽位展示模式。
  - `RigSetupDrawer` 与 `PhysicsSimDrawer` 由 `ModelAnimEditorOverlays` 统一托管（`width: min(340px, calc(100% - 16px))`、`max-height: calc(100% - 16px)`，`nw-side` 过渡，固定顶栏配 `overflow-y: auto` 正文），承载骨架识别/单段弯折/战斗姿态/FBIK 锁定/关节限位，以及空间切换/抛物线瞄准/OBB 刚体仿真/次级弹簧，不新增停靠面板或扩充 42px 顶部工具栏。

### 3.3 UV 映射、五模式时间轴与纹理检视

- **组件**：`ModelTextureUvPanel`、`ModelTextureListTab`、`AnimationTimelinePanel`、`CreateAnimationDialog`、`TimelineTransportBar`、`TimelineModeHeader`、`TimelineBodyHost`、`TimelineKeyframeEditor`、`DopeSheetToolbar`、`DopeSheetTree`、`DopeSheetCanvas`、`GraphEditorCanvas`、`GraphEditorRail`、`EffectTrackRow`、`EffectMarkerEditor`、`CombatFrameTrack`、`CombatExportDialog`、`AnimEfficiencyBar`、`ControllerGraphCanvas`、`ControllerNodeInspector`、`ControllerContextBar`、`ControllerTransitionLog`、`MolangSandboxPanel`、`TextureInspectorView`、`TextureToolbar`、`TextureSidePanel`、`TextureQuickBindDialog`
- **说明**：
  - `ModelTextureUvPanel` 提供 UV 映射与项目贴图双页签（只读预览时仅禁写绑定）；`model` 子模式下底部时间轴默认折起以释放视口高度，切至 `animation` 自动展开。
  - `AnimationTimelinePanel` 采用 2 层紧凑头栏（`TimelineTransportBar` + `TimelineModeHeader`），承载五模式时间轴：
    - **摄影表（`dopesheet`）**：共享 `24px` 同步行模型与 `--nw-timeline-gutter-w` 左槽对齐的 `DopeSheetTree`（含 `Summary Track`、骨骼折展、通道色点与过滤）+ 虚拟化 `DopeSheetCanvas`（光标锚定缩放、横滑/中键平移、FPS 帧吸附、`LoopRange` 拖拽柄与右键菜单）+ 精简 `TimelineKeyframeEditor`；
    - **曲线图（`graph`）**：`GraphEditorCanvas` + `GraphEditorRail`（`--nw-error` / `--nw-success` / `--nw-info` 三轴曲线配 named-color 兜底）；
    - **音画事件轨**：默认折叠的 `EffectTrackRow` + `EffectMarkerEditor`（项目音频检索、本地导入、静音/音量/偏移与可拖拽粒子/脚本/音效标记）；
    - **战斗帧（`combat`）**：5 态战斗帧色带 `CombatFrameTrack`（`--nw-*-soft` + `--nw-*` 描边配 `--nw-text` 保障 4.5:1 对比度）+ `CombatExportDialog`；
    - **效率工具与状态机（`tools` / `controller`）**：`AnimEfficiencyBar`、`ControllerGraphCanvas`（集成 `ControllerContextBar` / `ControllerNodeInspector` / `ControllerTransitionLog`）+ `MolangSandboxPanel`（`< 600px` 宽自动纵向堆叠）。
  - 纹理与纹理元数据路由至 `TextureInspectorView`（像素预览、九宫格、引用检视与 `TextureQuickBindDialog` 快捷绑定）。

## 4. Agent 协同面板

- **组件**：`AgentChatPanel`、`AgentChatHeader`、`AgentHistoryPopover`、`AgentChatTurnCard`、`AgentAttachmentList`、`AgentDiffBlock`、`AgentPermissionCard`、`AgentProcessAccordion`、`AgentChatComposer`、`AgentMentionPopover`、`AgentSlashCommandMenu`、`AgentMarkdownBody`、`AgentMockupCard`、`AgentMockupInfoSidebar`、`AgentMockupViewerModal`、`AgentCanvasDiffModal`、`AgentCanvasDiffVisualStage`、`AgentZoomToolbar`
- **说明**：右侧常驻窗口级 Agent 协同面板，支持拖拽调宽、历史切换、思维过程折叠、权限确认卡、斜杠命令与 `@` 引用补全、视觉设计稿卡片与全屏审查弹窗（`AgentMockupViewerModal`），以及图文草稿前后卷帘/并排/像素差异对比弹窗（`AgentCanvasDiffModal` + `AgentCanvasDiffVisualStage` + `AgentZoomToolbar`）。
