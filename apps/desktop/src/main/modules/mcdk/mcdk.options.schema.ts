/** MCDK 设置的校验与默认值（README「mcdev.json 配置参数」）；写进配置文件的形式见 mcdk.options.mapper。 */
import { z } from 'zod'
import type { McdkOptions } from '../../../shared/dto/mcdk'

const flag = (value: boolean) => z.boolean().default(value)
const port = (value: number) => z.number().int().min(1024).max(65535).default(value)
const keyCode = (value: number | null) => z.number().int().min(1).max(255).nullable().default(value)
const coordinate = z.number().int().min(-20000).max(20000)

const isJsonObject = (text: string): boolean => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === 'object' && value !== null && !Array.isArray(value)
  } catch {
    return false
  }
}

const pluginSchema = z.object({
  key: z.string().regex(/^[0-9a-f]{8}$/),
  path: z.string().min(1).max(1024),
  enable: z.boolean(),
  id: z.string().trim().max(128),
  priority: z.number().int().min(-1000).max(1000),
  config: z.string().max(20000).refine(isJsonObject, '插件配置必须是 JSON 对象')
})

const windowSchema = z.object({
  alwaysOnTop: flag(false),
  hideTitleBar: flag(false),
  hideTaskbarIcon: flag(false),
  titleBarColor: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .nullable()
    .default(null),
  // 不低于约 10%，避免窗口看不见
  opacity: z.number().int().min(26).max(255).nullable().default(null),
  size: z
    .object({
      width: z.number().int().min(320).max(7680),
      height: z.number().int().min(240).max(4320)
    })
    .nullable()
    .default(null),
  position: z.object({ x: coordinate, y: coordinate }).nullable().default(null),
  corner: z.enum(['topLeft', 'topRight', 'bottomLeft', 'bottomRight']).nullable().default(null)
})

/** 每一组都带默认值：设置文件缺少的字段按 MCDK 的默认值补上。 */
export const mcdkOptionsSchema = z.object({
  autoJoin: flag(true),
  background: flag(false),
  debugMod: flag(true),
  logProtocol: z.enum(['stdio', 'safaia']).default('stdio'),
  hotReload: z
    .object({
      // 与 mcdk run 一致默认关闭：多开时一次保存会带动同一项目的所有实例
      mods: flag(false),
      ui: flag(false),
      shaders: flag(false),
      materials: flag(false),
      particles: flag(false)
    })
    .prefault({}),
  keys: z
    .object({
      reload: keyCode(82),
      reloadWorld: keyCode(null),
      reloadAddon: keyCode(null),
      reloadShaders: keyCode(null),
      global: flag(false)
    })
    .prefault({}),
  experiments: z
    .object({
      dataDrivenBiomes: flag(false),
      upcomingCreatorFeatures: flag(false),
      experimentalCreatorCameras: flag(false),
      gametest: flag(false),
      deferredTechnicalPreview: flag(false)
    })
    .prefault({}),
  player: z
    .object({
      name: z.string().trim().min(1).max(32).default('developer'),
      skin: z.string().max(1024).nullable().default(null),
      slim: flag(false)
    })
    .prefault({}),
  window: windowSchema.prefault({}),
  netease: z.object({ chatExtension: flag(false) }).prefault({}),
  debuggers: z
    .object({
      modpc: z.object({ enabled: flag(false), port: port(5632) }).prefault({}),
      ptvsd: z.object({ enabled: flag(false), port: port(56788) }).prefault({})
    })
    .prefault({}),
  plugins: z.array(pluginSchema).max(32).default([])
})

export const defaultMcdkOptions = (): McdkOptions => mcdkOptionsSchema.parse({})
