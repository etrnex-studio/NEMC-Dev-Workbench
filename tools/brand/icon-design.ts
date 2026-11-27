/**
 * 正式图标“代码方块”的设计数据：自绘材质的方块，顶面中央是带外框的九点面板，左右两面是同样大小的屏幕
 * （左面终端、右面大号提示符）；三个面的 16×16 像素图、配色与等距投影。改图标改这里，然后运行 pnpm brand:icon。
 */

export type Point = readonly [number, number]

export interface Shape {
  readonly points: readonly Point[]
  readonly color: string
}

type Tones = Readonly<Record<string, string>>
export type Vec3 = readonly [number, number, number]
type Texture = (u: number, v: number) => string

/** 细节层级：small 用于 24 像素及以下，面板改成浅底。 */
export type Detail = 'full' | 'small'

/**
 * 一套材质：顶面与侧面的三种色块（M 主色、m 暗、L 亮）、外沿的高光与暗边，
 * 屏幕与面板的边框色。侧面另按朝向压暗。
 */
export interface Material {
  readonly top: Tones
  readonly side: Tones
  readonly rim: { readonly light: string; readonly dark: string }
  readonly bezel: string
}

/** 候选材质；OFFICIAL 是正式图标使用的一套。 */
export const MATERIALS = {
  ember: {
    top: { M: '#D9773A', m: '#C86A31', L: '#E58747' },
    side: { M: '#BF6130', m: '#AD562A', L: '#CC6E3B' },
    rim: { light: '#F29A62', dark: '#8C4220' },
    bezel: '#B9C2CE'
  },
  amber: {
    top: { M: '#D08C45', m: '#C07E3B', L: '#DE9C55' },
    side: { M: '#B8743A', m: '#A66833', L: '#C88345' },
    rim: { light: '#EAB070', dark: '#8E572A' },
    bezel: '#B9C2CE'
  },
  teal: {
    top: { M: '#3AA597', m: '#32968A', L: '#48B4A6' },
    side: { M: '#2F8A80', m: '#297D74', L: '#3A988D' },
    rim: { light: '#6CCDC0', dark: '#1F635C' },
    bezel: '#B9C2CE'
  },
  cobalt: {
    top: { M: '#4C7BD0', m: '#436EC0', L: '#5A89DC' },
    side: { M: '#3F68B4', m: '#385DA3', L: '#4B76C2' },
    rim: { light: '#86AEF0', dark: '#2B4A84' },
    bezel: '#B9C2CE'
  }
} as const satisfies Record<string, Material>

export type MaterialName = keyof typeof MATERIALS
export const OFFICIAL: MaterialName = 'amber'

const SCREEN_TONES: Tones = {
  S: '#1B1E22',
  l: '#8BE05F',
  w: '#F4F5F7',
  y: '#F2C14E'
}
// 顶面面板：F 外框、I 内底，九个点的颜色
const PANEL_TONES: Tones = {
  F: '#D3D8DE',
  I: '#2C3038',
  r: '#F0716A',
  g: '#8BE05F',
  y: '#F2C14E',
  b: '#5B9BFF',
  o: '#FF9F43',
  w: '#F4F5F7'
}
const SHADE = { left: 0.84, right: 0.66 } as const

/** 方块相对画布中心的缩放：不带底板，上下两个顶点离画布边缘各 8 个单位。 */
export const SCALE = 1.5

// 材质的色块分布（三个面共用，侧面左右镜像）：成片的平静色块，不做逐像素噪点
const NOISE = [
  'MMMMMMMMMMMMMMMM',
  'MMMMMLLMMMMMMmMM',
  'MMMMLLMMMMMMmmMM',
  'MmMMMMMMMMMMMMMM',
  'MmmMMMMMMLLMMMMM',
  'MMMMMMMMMLMMMMMM',
  'MMMMMMMMMMMMMmMM',
  'MMLMMMMMMMMMmmMM',
  'MLLMMMmMMMMMMMMM',
  'MMMMMmmMMMMMMMLM',
  'MMMMMMMMMMMMMLLM',
  'MMMmMMMMMMMMMMMM',
  'MMmmMMMMLMMMMMMM',
  'MMMMMMMLLMMMmMMM',
  'MMMMMMMMMMMmmMMM',
  'MMMMMMMMMMMMMMMM'
]

// 顶面中央的面板：一圈外框，里面 3×3 九个点
const PANEL = [
  '................',
  '................',
  '..FFFFFFFFFFFF..',
  '..FIIIIIIIIIIF..',
  '..FIrrIggIyyIF..',
  '..FIrrIggIyyIF..',
  '..FIIIIIIIIIIF..',
  '..FIbbIwwIooIF..',
  '..FIbbIwwIooIF..',
  '..FIIIIIIIIIIF..',
  '..FIggIyyIrrIF..',
  '..FIggIyyIrrIF..',
  '..FIIIIIIIIIIF..',
  '..FFFFFFFFFFFF..',
  '................',
  '................'
]

// 小尺寸的面板：内底换成外框的浅色，九个点糊在一起时仍是一块带彩点的浅色面板，不像一个黑洞
const PANEL_SMALL = PANEL.map((row) => row.replace(/I/g, 'F'))

// 右面：屏幕（B 边框、S 底色），粗的“>”与光标块，小尺寸下也能认出；四周露出材质
const PROMPT = [
  '................',
  '................',
  '................',
  '...BBBBBBBBBB...',
  '...BSSSSSSSSB...',
  '...BSllSSSSSB...',
  '...BSSllSSSSB...',
  '...BSSSllSSSB...',
  '...BSSSllSSSB...',
  '...BSSllSwwSB...',
  '...BSllSSwwSB...',
  '...BSSSSSSSSB...',
  '...BBBBBBBBBB...',
  '................',
  '................',
  '................'
]

// 左面：同样大小的终端，几行带提示符的命令
const TERMINAL = [
  '................',
  '................',
  '................',
  '...BBBBBBBBBB...',
  '...BSSSSSSSSB...',
  '...BSlSwwwwSB...',
  '...BSSSSSSSSB...',
  '...BSSyySwwSB...',
  '...BSSSSSSSSB...',
  '...BSlSwwwSSB...',
  '...BSSSSSSSSB...',
  '...BSlSwSSSSB...',
  '...BBBBBBBBBB...',
  '................',
  '................',
  '................'
]

function tone(tones: Tones, key: string): string {
  const color = tones[key]
  if (!color) throw new Error(`没有定义颜色：${key}`)
  return color
}

function shade(hex: string, factor: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const channel = (v: number) => Math.min(255, Math.round(v * factor))
  return (
    '#' +
    [n >> 16, (n >> 8) & 255, n & 255].map((v) => channel(v).toString(16).padStart(2, '0')).join('')
  )
}

const cell = (rows: readonly string[], u: number, v: number): string => rows[v]?.charAt(u) ?? ''
const GRID = 16

// 四角的铆钉（贴着外沿内侧）
const RIVETS = new Set(['1,1', '14,1', '1,14', '14,14'])

/** 材质一格：最外一圈上沿与左沿是高光、下沿与右沿是暗边，四角有铆钉，里面按色块分布取色。 */
function materialOf(m: Material, tones: Tones, mirror: boolean): Texture {
  return (u, v) => {
    if (v === 0 || u === 0) return m.rim.light
    if (v === GRID - 1 || u === GRID - 1) return m.rim.dark
    if (RIVETS.has(`${u},${v}`)) return m.rim.light
    return tone(tones, cell(NOISE, mirror ? GRID - 1 - u : u, v))
  }
}

/** 一个面的贴图：材质，盖上覆盖层（屏幕或面板，自己发光，不随面的明暗压暗）。 */
function faceTexture(
  m: Material,
  options: {
    tones: Tones
    overlay: readonly string[]
    ink: Tones
    factor: number
    mirror: boolean
  }
): Texture {
  const material = materialOf(m, options.tones, options.mirror)
  return (u, v) => {
    const over = cell(options.overlay, u, v)
    if (over === 'B') return m.bezel
    if (over && over !== '.') return tone(options.ink, over)
    return shade(material(u, v), options.factor)
  }
}

// 等距投影：x 轴向右下、y 轴向左下、z 轴向上；方块为 [0,2]³，中心落在画布中心 (128,128)
/** 三个可见面的参数方程：u、v 都在 [0,1]，顶面 u 向右下、v 向左下；两个侧面 v 向下。 */
export const SURFACES = {
  top: (u: number, v: number): Vec3 => [2 * u, 2 * v, 2],
  right: (u: number, v: number): Vec3 => [2, 2 - 2 * u, 2 - 2 * v],
  left: (u: number, v: number): Vec3 => [2 * u, 2, 2 - 2 * v]
} as const

const ISO_X = Math.sqrt(3) / 2
const UNIT = 40

export function project([x, y, z]: Vec3, scale: number): Point {
  const dx = (x - y) * ISO_X * UNIT
  const dy = ((x + y) / 2 - z) * UNIT
  return [128 + dx * scale, 128 + dy * scale]
}

interface Face {
  readonly surface: (u: number, v: number) => Vec3
  readonly texture: Texture
  readonly base: string
}

function facesOf(m: Material, detail: Detail): Face[] {
  const small = detail === 'small'
  return [
    {
      surface: SURFACES.top,
      texture: faceTexture(m, {
        tones: m.top,
        overlay: small ? PANEL_SMALL : PANEL,
        ink: PANEL_TONES,
        factor: 1,
        mirror: false
      }),
      base: tone(m.top, 'M')
    },
    {
      surface: SURFACES.right,
      texture: faceTexture(m, {
        tones: m.side,
        overlay: PROMPT,
        ink: SCREEN_TONES,
        factor: SHADE.right,
        mirror: true
      }),
      base: shade(tone(m.side, 'M'), SHADE.right)
    },
    {
      surface: SURFACES.left,
      texture: faceTexture(m, {
        tones: m.side,
        overlay: TERMINAL,
        ink: SCREEN_TONES,
        factor: SHADE.left,
        mirror: false
      }),
      base: shade(tone(m.side, 'M'), SHADE.left)
    }
  ]
}

/** 面上 [u0,u1)×[v0,v1) 这块格子投影后的四边形。 */
function quad(
  face: Face,
  [u0, v0, u1, v1]: readonly [number, number, number, number],
  scale: number
): Point[] {
  const corners: Point[] = [
    [u0, v0],
    [u1, v0],
    [u1, v1],
    [u0, v1]
  ]
  return corners.map(([u, v]) => project(face.surface(u / GRID, v / GRID), scale))
}

// 每行连续同色的格子合并成一个四边形
function faceRuns(face: Face, scale: number): Shape[] {
  const shapes: Shape[] = []
  for (let v = 0; v < GRID; v++) {
    let u = 0
    while (u < GRID) {
      const color = face.texture(u, v)
      let end = u + 1
      while (end < GRID && face.texture(end, v) === color) end++
      shapes.push({ points: quad(face, [u, v, end, v + 1], scale), color })
      u = end
    }
  }
  return shapes
}

/** 方块的全部多边形，按绘制顺序排列：先三个面的纯色底，再逐行的色块。 */
export function blockShapes(
  scale: number,
  options: { material?: Material; detail?: Detail } = {}
): Shape[] {
  const faces = facesOf(options.material ?? MATERIALS[OFFICIAL], options.detail ?? 'full')
  return [
    ...faces.map((face) => ({ points: quad(face, [0, 0, GRID, GRID], scale), color: face.base })),
    ...faces.flatMap((face) => faceRuns(face, scale))
  ]
}
