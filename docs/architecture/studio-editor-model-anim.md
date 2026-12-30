# 编辑器平台：模型、动作与纹理编辑域

> 状态：生效 · 更新：2026-12-28
>
> 总览与并发边界见 [编辑器平台](studio-editor.md)，组件清单见 [编辑器平台组件规范](../ui/studio-editor-components.md)。

## 1. 统一资产包解析器（`AssetPackResolver`）

- `createAssetPackResolver` 统一调度基岩版叠层资源包（包装 `ResourcePackStack` 与 `project.packs`，索引 `models/`、`animations/`、`animation_controllers/`、`entity/`、`attachables/`、`textures/` 与纹理 sidecar）及 Java 扩展槽（`assets/<namespace>/`、`namespace:path` 与 32 层 `parent` 链解析及环路检测）。
- 所有相对路径、引用字符串、sidecar 与字体读取前强制经 `isRealPathInsideDir` / `isInsideAnyAllowedRoot`（配合 `REAL_ROOTS_CACHE` 缓存与 `stat` 快速失败）校验位于项目根目录或合法 `overlayRoots` 内。
- 贴图尺寸探测由 `assets.image-meta.ts` 仅读取 PNG/TGA/JPEG 文件头并校验魔数；实体关联检索配合原文预筛与有界并发执行。

## 2. 跨版本模型与动作核心引擎（`@workbench/mc-model-anim-engine`）

### 2.1 中间表示、Molang 与 Codec 契约

- **版本中立 IR 与格式档案**：包含 `RigPhysicsMeta`、`RigSidecarDocument`、`SingleSegmentBendConfig`、`StanceBasePoseConfig`、`VirtualTorsoExpansionMeta` 与 `TextureRenderMode`（`'default' | 'emissive' | 'additive' | 'layered'`）；内置 35+ 能力位 `ModelFormatProfile`（8 个预置档案）。
- **CSP 安全 Molang 求值器**：纯 TS 无 `eval`，支持 `q.*`/`v.*`/`t.*`/`c.*`/`math.*`、短路/多语句 `return`、`invertMolang` 与变量提取。
- **几何、DQS 体素蒙皮与 UV**：
  - `buildCubeGeometryData` 跳过 `enabled === false` 省略面、`box_uv` 使用 `floorBoxAxis` 与 `1/64` 纹素内缩、支持 `perTextureUvSize`、为零面积 UV 生成兜底并合并连续同材质面分组；`buildTextureMeshGeometryData` 生成 XZ 双面与合并轮廓挤出侧壁；`buildMeshSkinningData` 支持多边形角序整理与多材质 `Armature` 蒙皮。
  - `dqs-skinning.ts`、`skinned-voxel-geometry.ts` 与 `dqs-limb-and-torso.ts` 为躯干与四肢（含 `inflate = 0.25` 外衣/袖套）生成 6–8 环位置/权重焊接、面法线/UV 拆分、外衣内部环 Y 平面严格对齐核心层及零模长刚体兜底的双四元数蒙皮网格。
- **编解码对齐**：
  - `java_block`：支持 `texture_size` ↔ `[0..16]` UV 双向缩放、缺省面相对自动 UV、`#missing`、烘焙 `inflate`、MC 1.21.11+ 多轴旋转、`light_emission` 与 `shade_direction_override`。
  - `bedrock_entity` / `bedrock_old`：识别 `< 1.12.0` 旧版几何并保留 JSONC Span 与版本声明、补全省略 `uv_size`、按需输出 `bone.mirror`、仅将 `bone.inflate` 传给直接子立方体、往返 `_null_` 定位器为 `NullObjectNode`、大小写无关骨骼解析。
  - `.bbmodel` / `geckolib4` / PAL 烘焙：`.bbmodel` 统一以 `format_version: '5.0'` 导出并在解码 `< 5.0` 时转换 Molang 轴向符号；`geckolib4` 保留规范小数时间戳与 `easing`/`bezier`；支持 `bakeHierarchicalClipToFlatSixBone`（含 `ZYX` 多轴对齐、`mapForearmShinToBend` 肘膝折叠、默认 `isolateFirstPersonArms` 第一人称隔离与 `diagnoseClipExportCompatibility` 诊断）。

### 2.2 FK / Auto-Rig / 3 段柔弯 FBIK / 物理与动画求值内核

- **FK、Auto-Rig 与形变/姿态**：
  - `math/scene-fk.ts`（含零分配缓冲区 `solveSceneFkIntoBuffers`）与渲染器保持完全一致的骨骼与 `LocatorNode` 变换语义。
  - `rig/auto-rig.ts` 将模型分类为 `humanoid_6` / `humanoid_14` / `quadruped` / `custom`，对 0-cube 且含子骨组的 `body` 隔离为 `'custom'`，自动识别多段脊柱链（`spineChain` / `spineWeights`）及 3 段柔弯四肢链（`flexSplitBone` + `[0.45, 0.55]` 与纯 X 单轴铰链限位）；`rig/meta/` 提供侧车校验与旧版迁移回填（拒绝外部模型路径字段）。
  - `rig/prop-presets.ts` 提供 5 种程序化武器预设（`mc_sword`/`mc_chokuto`/`mc_axe`/`mc_spear`/`mc_shield`）与参考盒 `primitiveBox`；`rig/bend/` 支持 6 骨人偶单段肢体/躯干双轨形变（`flexible_dqs` / `rigid_approx`、`two_seg_legacy` / `three_seg`）及 `.bend.geo.json` 导出；`rig/stance-pose.ts` 支持战斗姿态基准合成、逆减与烘焙。
- **零分配 FBIK 与限位**：`ik/joint-limits.ts` 与 `ik/fbik/` 提供预分配 `Float64Array` 工作区的多末端锁定 FBIK 求解器，支持三段柔弯 6 步 Newton-Raphson 求解（残差 `< 0.05px`）、`lockedBones` 在 FBIK 内部与回写层双重硬拦截、多段脊柱动态重归一化分配、LCA `pelvis` 位移防上下身脱节，以及 `FbikLookAtConstraint` 与 `FbikChestPullConstraint`。
- **纯 TS 物理端口与抽稀（零第三方耦合）**：`physics/ports.ts` 定义 `PhysicsWorldPort` 契约隔离 `rapier3d` 与 `three`；提供抛射逆向求解（`ballistics.ts`）、空间切换与烘焙（`space-switch.ts`）、区间副手 IK 随动烘焙（`ik-follow-bake.ts`）、阻尼次级弹簧仿真与防穿模烘焙（`secondary-spring*.ts`，默认 `maxDepth=1` 刚体单摆隔离与跳过 0-cube 锚点）及连续欧拉解缠 + 3D RDP 抽稀 + Clamped Bezier 切线拟合（`trajectory-unbake.ts`）。
- **动画求值、编辑算子与状态机**：`clamped-bezier.ts`（Fritsch-Carlson 防过冲）、`euler-filter.ts`（跨 `±180°` 连续解缠）、`evaluator.ts`（预编译缓存、`rotationGlobal`、`quaternionInterpolation`、`loopWrap`、`pre`/`post`）、`legacy-hierarchy.ts`（旧版 6 骨剪辑在双段躯干上的枢轴补偿）、`blender.ts`（多层叠播）、`edit-ops.ts`（区间编辑、Tween 偏置、增量烘焙、姿态镜像、时间缩放）、`bone-match.ts` & `kinematics-diagnostics.ts`（骨骼匹配与着地/限位/质心数值诊断）、`controller-runtime.ts`（`animation_controllers` 实时跳转、`MAX_TRANSITIONS_PER_TICK = 8` 熔断、Hermite 混合）与 `combat-export.ts`（5 态战斗帧 ModSDK Python / Java ARPG 导出）。

## 3. 3D WebGL2 渲染管线、交互与时间轴

- **窗口级单 `WebGLRendererHost` 与纹理缓存**：
  - `EditorWindowView` 窗口级 `provide` 单实例 `WebGLRendererHost`（`SRGBColorSpace` + `NoToneMapping`，`PerTab3DStateCache` 切页/分页不重建上下文；`fbo-readback.ts` 与屏幕画布像素一致）。
  - `GpuTextureCache`（128 MB / 256 条目 LRU）强制 `NearestFilter`、`generateMipmaps = false`、`SRGBColorSpace`，PNG/JPEG 预翻转并置 `flipY = false` 对齐内置 Clean-room `.tga` 与 `fallback-texture.ts`；`ViewportMaterialFactory` 池化 `ShaderMaterial` 并自带 `16×16` 程序化兜底棋盘格纹理。
- **Clean-room GLSL3 着色器与增量更新**：
  - 实现 `texture`（含 `centroid`、`EMISSIVE`、Java 染色、`LIGHT_EMISSION`）、`layered`、`solid`、`uv_helper`、`direction_helper`、`marker`、`brush_outline` 7 对着色器与 6 种视口模式；主渲染 5 套着色器经 `dqs-shader-glsl.ts` 接入双四元数蒙皮，`onBeforeRender` 为主视图、`fpGraph` 与每个洋葱皮槽绑定独立 `DqsPoseUniformBlock`。
  - `viewport-dqs-sync.ts` 维护 `poseEpoch` 保证热路径零 CPU 顶点重建，仅在点击/框选时写入独立 `cpuPickGeo`（不覆写 GPU VBO）；`scene-diff-plan.ts` / `scene-diff-apply.ts` 执行增量场景修补与单立方体重建；`animation-pose-eval.ts` 记忆静态时间点姿态；`viewport-overlay-runtime.ts` 托管 3D 运动轨迹、IK 叠加层、实体洋葱皮、粒子脉冲与程序化移动地面，配合 `viewport-lifecycle.ts` 按需渲染循环。
- **唯一指针入口与拖拽仲裁**：
  - `createViewportPointerController` 作为画布唯一指针入口，以 `4px` 阈值隔离点击与拖拽，连续轨道操控仅写入宿主缓存、停稳后同步响应式状态。
  - `createOverlayDragDispatcher` 按优先级仲裁 IK 手柄/极向量/骨盆双质心（`__pelvis__` / `pelvis_aim`）/上胸双质心（`chest_move` / `chest_aim`）/头部准星（`head_aim`）、3D 轨迹控制球与物理抛物线瞄准挂钩；拖拽期零提交、松手单步入撤销栈，并提供 `Alt+R` 分部回正。
- **源文档与动态弯折文档隔离**：`use-rig-physics.ts` 分离未修改 `sourceDoc`（侧车 `.mcwb/anim/<hash16>.rig.json` 持久化，外部只读模型仅按 `external:<sha256>` 键控）与动作子模式动态扩展的 `effectiveRenderDoc`；`editors/model-anim/physics/` 懒加载隔离 `@dimforge/rapier3d-compat`（CSP 放行 `'wasm-unsafe-eval'`），发射起点锁定在 `PhysicsSimConfig.launchTimeSec` 且 `baking` 与预览 `simulating` 严格分离。
- **五模式时间轴、音画同步与预览载体**：
  - 五模式时间轴与 UI 结构见 [编辑器平台组件规范 §3.3](../ui/studio-editor-components.md#33-uv-映射五模式时间轴与纹理检视)；`timeline-audio-sync.ts` 受主循环驱动，折叠态仍同步音频播放与暂停刮擦试听，支持 `sounds/` 扫描与安全导入。
  - 独立动画/控制器/实体视图无几何体时显示 `EmptyViewportGuide`，支持项目模型、内置 Steve/Alex 人偶与外部只读单文件（`<= 16 MB`，不注册进 `SessionRegistry`）作为只读预览载体，支持主视口多挂件跟随、`.geo.json` 挂载 `.animation.json` 双向写回与跨标签冲突拦截，以及 Blockbench 外联热重载。

## 4. 渲染双向 RPC 桥与 MCP `studio_anim` 协同

- **双向 RPC 桥（`sessions.rpc.ts` / `editor-window-rpc.ts`）**：主进程经 `studio-editor:renderer-rpc-request/reply` 构建 `EditorRendererRpcPort`（默认 `15s` 超时熔断，动图导出 `30s`），窗口级托管激活、后台与纹理页签的离屏 WebGL2 FBO Contact Sheet（含 4 棱 3D 速度热力 Tube 轨迹）、循环 GIF89a/APNG 导出与 Rapier3D OBB 物理模拟。
- **三源编辑与内置虚拟人偶**：兼容 `session_text`、`mounted_anim` 与 `sidecar_only`；`model-anim.virtual.ts` 支持按 `projectId` 隔离的 `builtin://steve` / `builtin://alex` 内存构模会话（几何体严格只读，允许保存挂载动画与 `.rig.json`）。
- **MCP `studio_anim` 14 项工具**：在 `/mcp?mode=compact&scope=studio_anim` 暴露 `studio_anim_sessions`、`studio_anim_open`、`studio_anim_inspect`、`studio_anim_render_sheet`、`studio_anim_render_preview_clip`（硬限 `<= 48` 帧 / `<= 3.2MB`）、`studio_anim_pose_ik`、`studio_anim_pose_ik_batch`（1~256 帧批量重求解）、`studio_anim_simulate_physics`、`studio_anim_edit_timeline`（最多 64 步原子编辑）、`studio_anim_rig_config`、`studio_anim_draft_ops`、`studio_anim_checkpoint`、`studio_anim_validate` 与 `studio_anim_validate_save`（双闸门落盘 + 可选 MCDK `resources` 热重载）；渲染端通过 `draft-ghost-overlay.ts` 同屏叠显 Live 实体与 Draft 虚影。
