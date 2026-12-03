/** 项目封面与背景：读出界面用的缩略图，以及按用户的选择写入 .mcwb/images 与标记。 */
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  COVER_PRESETS,
  IMAGES_PATH,
  type WorkbenchAppearance,
  type WorkbenchFile
} from '@workbench/workspace-core'
import { fail, isOk, ok, type Result, mapOk } from '@workbench/shared'
import type { AppearanceChange, ProjectAppearanceView } from '../../../../shared/dto/projects'
import { projectIcon } from './projects.assets'
import { writeMarker } from '../projects.marker'
import type { ImagePort, ProjectsDeps } from '../projects.ports'
import type { DialogTitle } from '../../../infra/file-dialogs'

type Encoding = Parameters<ImagePort['encode']>[1]

/** 写入 .mcwb 的尺寸上限（控制仓库体积）与交给界面的尺寸。 */
const STORE: Readonly<Record<'cover' | 'background', Encoding>> = {
  cover: { maxSide: 512, format: 'png' },
  background: { maxSide: 1920, format: 'jpeg' }
}
const VIEW: Readonly<Record<'cover' | 'background', Encoding>> = {
  cover: { maxSide: 256, format: 'png' },
  background: { maxSide: 960, format: 'jpeg' }
}
const FILE_NAME = { cover: 'cover.png', background: 'background.jpg' } as const
const MAX_SOURCE_BYTES = 20 * 1024 * 1024
const MAX_VIEW_CACHE = 48
const viewCache = new Map<string, { stamp: string; url: string }>()

function putViewCache(file: string, entry: { stamp: string; url: string }): void {
  viewCache.delete(file)
  viewCache.set(file, entry)
  while (viewCache.size > MAX_VIEW_CACHE) {
    const oldest = viewCache.keys().next().value
    if (oldest === undefined) break
    viewCache.delete(oldest)
  }
}

/** 没有设置封面时按项目 ID 选一套渐变：同一个项目在每台电脑上都一样。 */
export function presetFor(id: string): number {
  let hash = 0
  for (const ch of id.toUpperCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0
  return hash % COVER_PRESETS
}

const imagesDir = (dir: string): string => join(dir, ...IMAGES_PATH.split('/'))

/** .mcwb/images 中的图片缩成界面用的尺寸；按文件大小与修改时间缓存。 */
async function viewOf(file: string, kind: 'cover' | 'background', images: ImagePort) {
  try {
    const info = await stat(file)
    if (!info.isFile() || info.size > MAX_SOURCE_BYTES) return ''
    const stamp = `${info.size}:${info.mtimeMs}`
    const cached = viewCache.get(file)
    if (cached?.stamp === stamp) {
      putViewCache(file, cached)
      return cached.url
    }
    const encoded = images.encode(await readFile(file), VIEW[kind])
    const mime = VIEW[kind].format === 'png' ? 'image/png' : 'image/jpeg'
    const url = encoded
      ? `data:${mime};base64,${Buffer.from(encoded.bytes).toString('base64')}`
      : ''
    putViewCache(file, { stamp, url })
    return url
  } catch {
    // 图片被删掉或无法读取时按没有设置处理
    return ''
  }
}

export interface AppearanceRead {
  readonly iconUrl: string
  readonly coverPreset: number
  readonly backgroundUrl: string
  readonly appearance: ProjectAppearanceView
}

export async function readAppearance(
  dir: string,
  workbench: WorkbenchFile,
  images: ImagePort
): Promise<AppearanceRead> {
  const { cover, background } = workbench.appearance
  const packIcon = await projectIcon(
    dir,
    workbench.packs.map((p) => p.path)
  )
  const custom =
    cover?.source === 'image' ? await viewOf(join(imagesDir(dir), cover.file), 'cover', images) : ''
  const iconUrl = cover?.source === 'gradient' ? '' : custom || packIcon
  return {
    iconUrl,
    coverPreset: cover?.source === 'gradient' ? cover.preset : presetFor(workbench.id),
    backgroundUrl: background
      ? await viewOf(join(imagesDir(dir), background), 'background', images)
      : '',
    appearance: {
      cover: cover?.source ?? 'auto',
      background: background ? 'image' : 'cover',
      hasPackIcon: packIcon !== ''
    }
  }
}

/** 把一张图片按 kind 的上限重新编码后写入 .mcwb/images，返回文件名。 */
async function storeImage(
  dir: string,
  kind: 'cover' | 'background',
  input: { bytes: Uint8Array; images: ImagePort }
): Promise<Result<string>> {
  const encoded = input.images.encode(input.bytes, STORE[kind])
  if (!encoded) return fail('invalid', '无法识别这张图片', { code: 'bad_image' })
  await mkdir(imagesDir(dir), { recursive: true })
  await writeFile(join(imagesDir(dir), FILE_NAME[kind]), encoded.bytes)
  return ok(FILE_NAME[kind])
}

const removeImage = (dir: string, kind: 'cover' | 'background') =>
  rm(join(imagesDir(dir), FILE_NAME[kind]), { force: true })

export interface AppearanceInput {
  readonly dir: string
  readonly workbench: WorkbenchFile
  readonly hasPackIcon: boolean
}

type AppearanceDeps = Pick<ProjectsDeps, 'chooseFile' | 'images' | 'platform'>

export async function pickBytes(
  deps: AppearanceDeps,
  title: DialogTitle
): Promise<Result<Uint8Array>> {
  const path = await deps.chooseFile(title, ['png', 'jpg', 'jpeg'])
  if (!isOk(path)) return path
  const info = await stat(path.value)
  if (info.size > MAX_SOURCE_BYTES) {
    return fail('invalid', '图片超过 20 MB', { code: 'file_too_large', params: { limit: '20 MB' } })
  }
  return ok(new Uint8Array(await readFile(path.value)))
}

/** 新的封面设置；图片类的来源先写入文件。 */
async function nextCover(
  input: AppearanceInput,
  change: Extract<AppearanceChange, { target: 'cover' }>,
  deps: AppearanceDeps
): Promise<Result<WorkbenchAppearance['cover'] | null>> {
  if (change.source === 'default') return ok(null)
  if (change.source === 'gradient') return ok({ source: 'gradient', preset: change.preset })
  if (change.source === 'pack') {
    return input.hasPackIcon
      ? ok({ source: 'pack' })
      : fail('invalid', '项目里没有包图标', { code: 'no_pack_icon' })
  }
  if (
    change.source === 'platform' &&
    !input.workbench.bindings.some((b) => b.componentId === change.componentId)
  ) {
    return fail('invalid', '这个组件没有关联到项目', { code: 'not_bound' })
  }
  const bytes =
    change.source === 'platform'
      ? await deps.platform.coverImage(change.componentId)
      : await pickBytes(deps, 'coverImage')
  if (!isOk(bytes)) return bytes
  const file = await storeImage(input.dir, 'cover', { bytes: bytes.value, images: deps.images })
  return mapOk(file, (v) => ({ source: 'image', file: v }))
}

async function nextBackground(
  input: AppearanceInput,
  change: Extract<AppearanceChange, { target: 'background' }>,
  deps: AppearanceDeps
): Promise<Result<string | null>> {
  if (change.source === 'default') return ok(null)
  const bytes = await pickBytes(deps, 'backgroundImage')
  if (!isOk(bytes)) return bytes
  return storeImage(input.dir, 'background', { bytes: bytes.value, images: deps.images })
}

/** 从平台组件创建项目时，把组件图标存为封面；失败时由调用方跳过。 */
export async function platformCover(
  dir: string,
  componentId: string,
  deps: Pick<ProjectsDeps, 'images' | 'platform'>
): Promise<Result<WorkbenchAppearance['cover']>> {
  const bytes = await deps.platform.coverImage(componentId)
  if (!isOk(bytes)) return bytes
  const file = await storeImage(dir, 'cover', { bytes: bytes.value, images: deps.images })
  return mapOk(file, (v) => ({ source: 'image', file: v }))
}

function omit(value: WorkbenchAppearance, key: keyof WorkbenchAppearance): WorkbenchAppearance {
  const copy = { ...value }
  delete copy[key]
  return copy
}

/** 修改封面或背景：写入图片与标记；改回默认或换成非图片来源时删除旧图片。 */
export async function changeAppearance(
  input: AppearanceInput,
  change: AppearanceChange,
  deps: AppearanceDeps
): Promise<Result<null>> {
  const current = input.workbench.appearance
  let appearance: WorkbenchAppearance
  if (change.target === 'cover') {
    const cover = await nextCover(input, change, deps)
    if (!isOk(cover)) return cover
    if (cover.value?.source !== 'image') await removeImage(input.dir, 'cover')
    appearance = cover.value ? { ...current, cover: cover.value } : omit(current, 'cover')
  } else {
    const background = await nextBackground(input, change, deps)
    if (!isOk(background)) return background
    if (!background.value) await removeImage(input.dir, 'background')
    appearance = background.value
      ? { ...current, background: background.value }
      : omit(current, 'background')
  }
  await writeMarker(input.dir, { ...input.workbench, appearance })
  return ok(null)
}
