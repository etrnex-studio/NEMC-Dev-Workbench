/** 编辑器 · 模型动作（FBIK 姿态与批量轨迹、物理/随动烘焙、时间轴原子批量编辑与骨骼装配）。 */
import { z } from 'zod'
import { defineTool } from '../define'
import {
  animTabIdSchema,
  animTargetSchema,
  boneNameListSchema,
  boneNameSchema,
  builtinPropPresetSchema,
  ikChainIdSchema,
  interpolationSchema,
  mirrorModeSchema,
  poseBatchFrameSchema,
  poseChestSchema,
  poseHeadSchema,
  poseLimbsSchema,
  posePelvisSchema,
  primitiveBoxPropSchema,
  propScaleVec3Schema,
  resetLocalSchema,
  timelineStepSchema,
  vec3Schema
} from './studio-anim.schemas'

export const studioAnimPoseIk = defineTool({
  name: 'studio_anim_pose_ik',
  group: 'studio_anim',
  risk: 'local',
  title: 'FBIK 全身语义姿态控制',
  description:
    '基于角色语义的 FBIK 全身与局部姿态控制：支持 3 段柔弯四肢精确解析 2-Bone IK（过渡肘/膝纯 X 单轴分角）、多段脊柱协同、LCA 骨盆位移/旋转、胸腔（chest_move / aim）、头部注视、四肢末端 IK、双脚接地（groundFeet）、lockedBones 双层硬拦截与单次覆盖（传 [] 临时全解锁）、左右镜像与局部复位，默认写入 draft。rotationDeg 与 studio_anim_inspect.bones[].localRotDeg 同属编辑器右手系，落盘 Bedrock .animation.json 时自动转换坐标系。',
  input: {
    tabId: animTabIdSchema,
    target: animTargetSchema,
    clipName: z.string().trim().min(1).max(128).optional().describe('目标剪辑名'),
    timeSec: z.number().finite().min(0).max(3600).default(0).describe('K 帧时刻（秒），默认 0'),
    pelvis: posePelvisSchema.optional().describe('骨盆位移/旋转约束（经 LCA 骨防上下身脱节）'),
    chest: poseChestSchema.optional().describe('胸腔联动或朝向约束'),
    head: poseHeadSchema.optional().describe('头部注视目标或局部欧拉角'),
    limbs: poseLimbsSchema.optional().describe('四肢末端 IK 目标列表'),
    groundFeet: z
      .boolean()
      .optional()
      .describe(
        '计算脚底最低 Y 并调整双腿与骨盆的最近公共祖先骨骼（如 root 或 pelvis）的 position.y 使双脚贴合 y=0 地面'
      ),
    lockTorso: z
      .boolean()
      .optional()
      .describe(
        '四肢 IK 求解时是否锁定躯干（body/waist/spineChain）不参与肩部代偿，默认 true；传 false 允许躯干随伸展联动'
      ),
    lockedBones: boneNameListSchema
      .optional()
      .describe(
        '单次调用锁定骨骼覆盖列表（省略沿用 sidecar 持久化 lockedBones，传 [] 可临时全解锁）'
      ),
    mirror: mirrorModeSchema.optional().describe('左右姿态镜像'),
    resetLocal: resetLocalSchema.optional().describe('局部复位'),
    interpolation: interpolationSchema.optional().describe('插值方式')
  },
  run: async (args, { call }) => call('studio-editor:anim-pose-ik', args)
})

export const studioAnimPoseIkBatch = defineTool({
  name: 'studio_anim_pose_ik_batch',
  group: 'studio_anim',
  risk: 'local',
  title: '批量末端轨迹 FBIK 重求解',
  description:
    '按时间升序一次原子重求解 1~256 帧 FBIK 姿态轨迹：复用单次求解上下文与折弯法平面连续性、每帧初态严格采样自批处理前原始剪辑、自动对变动旋转轨执行欧拉角解卷绕，并支持可选 RDP 抽稀（decimate=true）仅合并变动通道，默认写入 draft。',
  input: {
    tabId: animTabIdSchema,
    target: animTargetSchema,
    clipName: z.string().trim().min(1).max(128).optional().describe('目标剪辑名'),
    frames: z
      .array(poseBatchFrameSchema)
      .min(1)
      .max(256)
      .describe('按时刻求解的帧目标列表（1~256 帧，内部自动按 timeSec 升序排列）'),
    lockedBones: boneNameListSchema
      .optional()
      .describe('批次默认锁定骨骼覆盖列表（单帧可再独立覆盖，传 [] 临时全解锁）'),
    lockTorso: z.boolean().optional().describe('批次默认是否锁定躯干，默认 true'),
    groundFeet: z.boolean().optional().describe('批次默认是否启用双脚接地'),
    interpolation: interpolationSchema.optional().describe('批次默认插值方式'),
    decimate: z
      .boolean()
      .optional()
      .describe('是否对变动通道执行 RDP 关键帧抽稀，默认 false 保留全部求解帧'),
    posTolerance: z.number().finite().min(0.001).max(10).optional().describe('位置抽稀误差阈值'),
    rotToleranceDeg: z
      .number()
      .finite()
      .min(0.01)
      .max(45)
      .optional()
      .describe('旋转抽稀误差阈值（度）')
  },
  run: async (args, { call }) => call('studio-editor:anim-pose-ik-batch', args)
})

export const studioAnimSimulatePhysics = defineTool({
  name: 'studio_anim_simulate_physics',
  group: 'studio_anim',
  risk: 'local',
  title: '物理模拟与自动抽稀烘焙',
  description:
    '执行刚体抛接（throw_catch）、弧顶逆向瞄准（apex_aim）、OBB 碰撞弹跳滚停（obb_bounce）、次级弹簧链（secondary_spring：默认 maxDepth=1 刚体单摆隔离、自动跳过 0-cube 锚点骨、默认 additive=true 叠加主帧并支持质量/阻尼/风阻与区间合并）、空间切换（space_switch）或区间四肢 IK 附着烘焙（ik_follow：双持副手随动主手/武器，带循环祖先防护且仅写 rotation 轨），自动抽稀降噪写入 draft。',
  input: {
    tabId: animTabIdSchema,
    target: animTargetSchema,
    clipName: z.string().trim().min(1).max(128).optional().describe('目标剪辑名'),
    mode: z
      .enum([
        'throw_catch',
        'apex_aim',
        'obb_bounce',
        'secondary_spring',
        'space_switch',
        'ik_follow'
      ])
      .describe('物理或随动烘焙模式'),
    boneName: boneNameSchema
      .optional()
      .describe('目标骨骼（刚体/弹簧/空间切换必填；ik_follow 模式可省略）'),
    chain: ikChainIdSchema
      .optional()
      .describe('ik_follow 目标四肢链：arm_l / arm_r / leg_l / leg_r'),
    referenceBone: boneNameSchema
      .optional()
      .describe('ik_follow 跟随参考骨骼名（省略时兼容回退 spaceReferenceBone）'),
    localOffset: vec3Schema
      .optional()
      .describe('ik_follow 参考骨骼局部坐标偏移（省略则在 startTimeSec 自动采样）'),
    poleDirection: vec3Schema.optional().describe('ik_follow 局部极向量方向'),
    sampleFps: z
      .number()
      .int()
      .min(5)
      .max(120)
      .optional()
      .describe('ik_follow 采样帧率（5~120，默认 30）'),
    lockedBones: boneNameListSchema
      .optional()
      .describe('ik_follow 单次锁定骨骼覆盖列表（传 [] 临时全解锁）'),
    lockTorso: z.boolean().optional().describe('ik_follow 是否锁定躯干（默认 true）'),
    startTimeSec: z.number().finite().min(0).max(3600).default(0).describe('起始时刻（秒）'),
    endTimeSec: z.number().finite().min(0).max(3600).optional().describe('结束时刻（秒）'),
    startPos: vec3Schema.optional().describe('起始位置'),
    apexPos: vec3Schema.optional().describe('弧顶位置（apex_aim 可选）'),
    targetPos: vec3Schema.optional().describe('落点目标位置'),
    arcHeightOffset: z.number().finite().min(0.1).max(500).optional().describe('相对弧高偏移'),
    initialVelocity: vec3Schema.optional().describe('初始线速度'),
    initialAngularVelDeg: vec3Schema.optional().describe('初始角速度（度/秒）'),
    gravityY: z.number().finite().min(-5000).max(0).optional().describe('重力加速度 Y'),
    groundY: z.number().finite().min(-500).max(500).optional().describe('地面高度 Y'),
    restitution: z.number().finite().min(0).max(1).optional().describe('弹性系数'),
    friction: z.number().finite().min(0).max(2).optional().describe('摩擦系数'),
    springChainId: z.string().trim().min(1).max(64).optional().describe('次级弹簧链 ID'),
    maxDepth: z
      .number()
      .int()
      .min(1)
      .max(32)
      .optional()
      .describe('secondary_spring 最大深度（含根骨，默认 1 仅根骨刚体单摆）'),
    excludeBones: z
      .array(boneNameSchema)
      .max(64)
      .optional()
      .describe('secondary_spring 排除骨骼列表（大小写无关）'),
    stiffness: z.number().finite().min(0).max(1e6).optional().describe('弹簧刚度覆盖'),
    damping: z.number().finite().min(0).max(1).optional().describe('弹簧阻尼覆盖（0~1）'),
    mass: z.number().finite().min(0.01).max(1000).optional().describe('弹簧质量覆盖（默认 1.0）'),
    maxAngleDeg: z.number().finite().min(0).max(180).optional().describe('弹簧最大偏角（度）'),
    gravityScale: z.number().finite().min(-100).max(100).optional().describe('弹簧重力缩放'),
    windVec: vec3Schema.optional().describe('弹簧风力向量'),
    dragFactor: z.number().finite().min(0).max(1e6).optional().describe('弹簧空气阻力系数'),
    additive: z
      .boolean()
      .optional()
      .describe('secondary_spring 是否保留并叠加原主帧曲线（默认 true）'),
    spaceTarget: z.enum(['world', 'parent', 'bone']).optional().describe('空间切换目标'),
    spaceReferenceBone: boneNameSchema.optional().describe('参考骨骼名'),
    posTolerance: z.number().finite().min(0.001).max(10).optional().describe('位置抽稀误差阈值'),
    rotToleranceDeg: z.number().finite().min(0.01).max(45).optional().describe('旋转抽稀误差阈值')
  },
  run: async (args, { call }) => call('studio-editor:anim-simulate-physics', args)
})

export const studioAnimEditTimeline = defineTool({
  name: 'studio_anim_edit_timeline',
  group: 'studio_anim',
  risk: 'local',
  title: '原子批量编辑动作时间轴',
  description:
    '原子批量编辑时间轴（最多 64 步扁平操作，默认写入 draft）：增删关键帧、插值与贝塞尔手柄、倍速缩放、对称镜像、欧拉角滤波、战斗帧窗口、音效/粒子/脚本事件轨与剪辑元信息；任一步失败整体回滚。坐标系约定：rotation/position 的 value 使用编辑器内部右手系（与 studio_anim_inspect 返回的 localRotDeg/localPos 一致），保存为 Bedrock .animation.json 时自动转换为旋转 (-rx, -ry, rz) 与位移 (-px, py, pz)。',
  input: {
    tabId: animTabIdSchema,
    target: animTargetSchema,
    clipName: z.string().trim().min(1).max(128).optional().describe('目标剪辑名'),
    label: z.string().trim().min(1).max(80).optional().describe('草稿标签说明'),
    steps: z
      .array(timelineStepSchema)
      .min(1)
      .max(64)
      .describe('按顺序执行的扁平时间轴步骤（1~64 步）')
  },
  run: async (args, { call }) => call('studio-editor:anim-edit-timeline', args)
})

export const studioAnimRigConfig = defineTool({
  name: 'studio_anim_rig_config',
  group: 'studio_anim',
  risk: 'local',
  title: '骨骼装配与预览人偶配置',
  description:
    '管理骨骼装配、骨架持久化补丁（set_rig_meta：lockedBones / flexSplitOverrides / spineWeights）、3 段 DQS 弯折、战斗姿态基准（stanceBasePose）、预览模型切换（steve/alex 或项目模型）、附着预览道具（attach_prop：filePath / 5 种内置武器预设 builtinPreset / 简易参考盒 primitiveBox 三选一互斥，scale 同步联动 prop:<id>:tip 坐标）以及模型局部姿态库读写。',
  input: {
    tabId: animTabIdSchema,
    target: animTargetSchema,
    action: z
      .enum([
        'get',
        'auto_rig',
        'set_rig_meta',
        'set_dqs_bend',
        'set_stance_pose',
        'switch_preview_model',
        'attach_prop',
        'remove_prop',
        'list_poses',
        'save_pose',
        'apply_pose',
        'delete_pose'
      ])
      .describe('配置或姿态库操作'),
    previewVariant: z.enum(['steve', 'alex']).optional().describe('内置人偶变体'),
    previewModelPath: z.string().trim().min(1).max(1024).optional().describe('项目预览模型路径'),
    rigPatch: z
      .object({
        lockedBones: boneNameListSchema.optional().describe('持久化 IK 锁定骨骼列表'),
        flexSplitOverrides: z
          .array(
            z
              .object({
                chainId: z.string().trim().min(1).max(128),
                weights: z.tuple([
                  z.number().finite().min(0).max(1),
                  z.number().finite().min(0).max(1)
                ])
              })
              .strict()
          )
          .max(16)
          .optional()
          .describe('3 段柔弯过渡骨与下段骨分角权重覆盖'),
        spineWeights: z
          .array(z.number().finite().min(0).max(1))
          .min(1)
          .max(8)
          .optional()
          .describe('多段躯干脊柱链分配权重')
      })
      .strict()
      .optional()
      .describe('action=set_rig_meta 时的骨架持久化补丁'),
    bendPatch: z
      .object({
        enabled: z.boolean().optional(),
        deformationMode: z.enum(['flexible_dqs', 'rigid_approx']).optional(),
        splitTorso: z.boolean().optional(),
        torsoSplitMode: z.enum(['two_seg_legacy', 'three_seg']).optional(),
        torsoSplitRatio: z.number().finite().min(0.3).max(0.7).optional(),
        dqsRingCount: z.number().int().min(6).max(8).optional()
      })
      .strict()
      .optional()
      .describe('DQS 弯折配置补丁'),
    stancePatch: z
      .object({
        enabled: z.boolean().optional(),
        squatDepth: z.number().finite().min(0).max(1).optional(),
        armBend: z.number().finite().min(0).max(1).optional(),
        captureFromClipTimeSec: z.number().finite().min(0).max(3600).optional()
      })
      .strict()
      .optional()
      .describe('战斗基准姿态补丁'),
    propSpec: z
      .object({
        id: z.string().trim().min(1).max(128).optional(),
        filePath: z
          .string()
          .trim()
          .min(1)
          .max(1024)
          .optional()
          .describe('项目道具几何文件路径（与 builtinPreset / primitiveBox 三选一互斥）'),
        builtinPreset: builtinPropPresetSchema
          .optional()
          .describe('内置武器预设（mc_sword / mc_chokuto / mc_axe / mc_spear / mc_shield）'),
        primitiveBox: primitiveBoxPropSchema
          .optional()
          .describe('程序化简易参考盒（size、pivotOffset、tipMarker）'),
        targetBone: boneNameSchema,
        offset: vec3Schema.optional(),
        rotationDeg: vec3Schema.optional(),
        scale: propScaleVec3Schema.optional().describe('三轴缩放（0.01~32），联动 prop:<id>:tip')
      })
      .strict()
      .optional()
      .describe('挂接预览道具规格'),
    propId: z.string().trim().min(1).max(128).optional().describe('要移除的道具 ID'),
    poseName: z.string().trim().min(1).max(128).optional().describe('姿态库条目名'),
    poseScope: z.enum(['all', 'upper_body', 'lower_body']).optional().describe('姿态作用范围'),
    clipName: z.string().trim().min(1).max(128).optional().describe('目标剪辑名'),
    timeSec: z.number().finite().min(0).max(3600).optional().describe('采样或应用时刻（秒）')
  },
  run: async (args, { call }) => call('studio-editor:anim-rig-config', args)
})
