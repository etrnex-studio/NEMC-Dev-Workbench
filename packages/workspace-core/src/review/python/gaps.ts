/**
 * 差异表：机审环境的存根与运行时、白名单、公开存根（mc-netease-sdk）不一致的已知各处，出自所有者的白名单导入测试的返回。
 * 命中的结果带条目 ID（界面文案 review.gaps.<id>）；同一份数据交给启动脚本修正存根的临时副本。
 */

const REVIEW_GAPS = ['component', 'ui-controls', 'view-binder', 'missing-module', 'md5'] as const
export type ReviewGap = (typeof REVIEW_GAPS)[number]

/** 公开存根有、机审环境解析不了的根（mod. 写法）：启动脚本从存根副本中删除。 */
const HIDDEN: Readonly<Record<Exclude<ReviewGap, 'md5'>, readonly string[]>> = {
  component: ['mod.client.component', 'mod.server.component', 'mod.common.component'],
  'ui-controls': ['mod.client.ui.controls'],
  'view-binder': [
    'mod.client.ui.viewBinder',
    'mod.client.ui.viewRequest',
    'mod.client.ui.NativeScreenManager'
  ],
  'missing-module': [
    'mod.common.system',
    'mod.server.gamePlay',
    'mod.client.ui.CustomUIControlProxy',
    'mod.client.ui.CustomUIScreenProxy',
    'mod.common.utils.timer',
    'mod.server.blockEntityData'
  ]
}

/** 白名单列出、公开存根与机审环境都解析不了的模块。 */
const ABSENT = ['mod.client.ui.miniMapBaseScreen', 'mod.builtin_modules', 'builtin_modules']

/** 各条目覆盖的模块根；相对写法 client.x 等同 mod.client.x。 */
const GAP_ROOTS: Readonly<Record<ReviewGap, readonly string[]>> = {
  ...HIDDEN,
  'missing-module': [...HIDDEN['missing-module'], ...ABSENT],
  md5: ['_md5']
}

const RELATIVE = /^(client|server|common)(\.|$)/

/** 相对写法补成 mod. 写法。 */
const absoluteModule = (module: string): string =>
  RELATIVE.test(module) ? `mod.${module}` : module

const within = (module: string, root: string): boolean =>
  module === root || module.startsWith(`${root}.`)

/** 模块（或 from 导入的 模块.名字）命中的差异条目。 */
export function gapOf(module: string): ReviewGap | null {
  const full = absoluteModule(module)
  return REVIEW_GAPS.find((id) => GAP_ROOTS[id].some((root) => within(full, root))) ?? null
}

/** 启动脚本对存根副本的修正。 */
export interface StubFixes {
  /** 从 Python 环境里找到并复制的顶层包与模块。 */
  readonly packages: readonly string[]
  /** 也加入导入路径的副本子目录：机审环境有顶层的 client、server、common。 */
  readonly aliases: readonly string[]
  /** 从副本中删除：机审环境解析不了。 */
  readonly hide: readonly string[]
  /** 补成空模块：机审环境能解析而公开存根没有。 */
  readonly add: readonly string[]
  /** 追加到模块末尾的代码。 */
  readonly append: Readonly<Record<string, string>>
  /** 本地解释器自带、机审环境没有的模块：导入时补一条 E0401。 */
  readonly unresolvable: readonly string[]
}

const COMMON_TYPES = [
  'BiomeType',
  'BlockType',
  'EffectType',
  'EnchantType',
  'EntityType',
  'ItemType',
  'KeyBoardType',
  'SysSoundType'
]

export const STUB_FIXES: StubFixes = {
  packages: ['mod', 'mod_log', 'Preset'],
  aliases: ['mod'],
  hide: Object.values(HIDDEN).flat(),
  add: [
    'singleton',
    'mod.client.clientEvent',
    'mod.client.ui.screenController',
    'mod.server.serverEvent',
    'mod.common.utils.colorUtil',
    ...COMMON_TYPES.map((name) => `mod.common.${name}`),
    'mod.common.entity',
    'mod.common.entity.entityconst',
    'Preset.Model.Blueprint',
    'Preset.Model.Blueprint.BaseUIBlueprintPart',
    'Preset.Model.Blueprint.BaseUIBlueprintScreen'
  ],
  append: { mod_log: 'engine_logger = logger\n' },
  unresolvable: GAP_ROOTS.md5
}
