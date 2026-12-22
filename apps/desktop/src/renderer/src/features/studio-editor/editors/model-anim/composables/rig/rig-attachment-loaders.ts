/** 骨骼挂件纹理加载、默认锚点骨解析与程序化武器/简易盒条目构建辅助。 */
import {
  buildBuiltinPropPresetDocument,
  buildPrimitiveBoxPropDocument,
  decodeSceneByFormat,
  hasRenderableSceneNodes,
  type BuiltinPropPreset,
  type BuiltPropAsset,
  type PrimitiveBoxPropSpec,
  type SceneDocument
} from '@workbench/mc-model-anim-engine'
import type * as THREE from 'three'
import type {
  ModelAssetTextureBinding,
  PreviewRigLoadResult
} from '../../../../../../../../shared/dto/studio-editor'
import type { GpuTextureCache } from '../../rendering'
import type { Vec3Tuple } from '../../rendering/types'
import type { AttachmentEntry } from './display-scene-builder'
import type { PersistedRigAttachment } from './preview-rig-ranking'
import { mergeContextTextures } from '../session/scene-codec-bridge'
import {
  decodeDataImageUri,
  extOfTexturePath,
  resolveEmbeddedTextureSource,
  runWithConcurrency
} from '../session/session-texture-ingest'

const PREFERRED_ATTACHMENT_BONES = ['rightitem', 'leftitem', 'head'] as const

export function decodeAttachmentDoc(
  assetKind: 'model' | 'bbmodel',
  text: string
): SceneDocument | null {
  const decoded = decodeSceneByFormat(
    assetKind === 'bbmodel' ? 'generic_mesh' : 'bedrock_entity',
    text
  )
  return hasRenderableSceneNodes(decoded.document) ? decoded.document : null
}

async function ingestEmbeddedAttachmentTextures(
  pid: string,
  cache: GpuTextureCache,
  ctx: { readonly doc: SceneDocument; readonly map: Map<string, THREE.Texture> }
): Promise<void> {
  for (const tex of ctx.doc.textures) {
    if (ctx.map.has(tex.id)) continue
    const embedded = resolveEmbeddedTextureSource(tex)
    const decoded = embedded ? decodeDataImageUri(embedded.uri) : null
    if (!embedded || !decoded) continue
    const loaded = await cache.getOrLoadFromBytes({
      key: `${pid}:att_emb:${tex.id}:${decoded.bytes.byteLength}`,
      projectId: pid,
      bytes: decoded.bytes,
      ext: decoded.ext,
      wrapMode: tex.wrapMode === 'repeat' ? 'repeat' : 'clamp'
    })
    if (!loaded) continue
    ctx.map.set(tex.id, loaded)
    for (const alias of embedded.aliases) ctx.map.set(alias, loaded)
  }
}

export async function buildAttachmentTextureMap(opts: {
  readonly projectId: string
  readonly textureCache: GpuTextureCache
  readonly doc: SceneDocument
  readonly diskTextures: readonly ModelAssetTextureBinding[]
}): Promise<ReadonlyMap<string, THREE.Texture>> {
  const map = new Map<string, THREE.Texture>()
  await runWithConcurrency(opts.diskTextures, 8, async (tex) => {
    const loaded = await opts.textureCache.getOrLoadFromBytes({
      key: `${opts.projectId}:att:${tex.textureRef}:${tex.bytes.byteLength}`,
      projectId: opts.projectId,
      bytes: tex.bytes,
      ext: extOfTexturePath(tex.filePath)
    })
    if (loaded) map.set(tex.textureRef, loaded)
  })
  await ingestEmbeddedAttachmentTextures(opts.projectId, opts.textureCache, { doc: opts.doc, map })
  return map
}

export function collectOrderedHostBones(doc: SceneDocument | null): readonly string[] {
  if (!doc) return []
  const byLower = new Map<string, string>()
  const ordered: string[] = []
  for (const node of Object.values(doc.nodes)) {
    if ((node.kind !== 'group' && node.kind !== 'locator') || !node.name) continue
    const lower = node.name.toLowerCase()
    if (byLower.has(lower)) continue
    byLower.set(lower, node.name)
    ordered.push(node.name)
  }
  const preferred: string[] = []
  const preferredSet = new Set<string>()
  for (const key of PREFERRED_ATTACHMENT_BONES) {
    const actual = byLower.get(key)
    if (actual) {
      preferred.push(actual)
      preferredSet.add(actual)
    }
  }
  return [...preferred, ...ordered.filter((n) => !preferredSet.has(n))]
}

export function resolveDefaultTargetBone(
  doc: SceneDocument | null,
  explicit?: string,
  preferredBone?: string
): string {
  if (explicit) return explicit
  const bones = collectOrderedHostBones(doc)
  if (preferredBone) {
    const hit = bones.find((b) => b.toLowerCase() === preferredBone.toLowerCase())
    if (hit) return hit
  }
  return bones[0] ?? preferredBone ?? 'rightItem'
}

/** 将程序化内置挂件资产的 16x16 调色板写入 GPU 纹理缓存并返回材质映射。 */
export function buildProceduralPropTextures(
  cache: GpuTextureCache,
  projectId: string | null,
  built: BuiltPropAsset
): ReadonlyMap<string, THREE.Texture> {
  const key = `procedural_prop_tex:${built.texture.id}`
  const tex =
    cache.get(key) ??
    cache.setFromRgba({
      key,
      projectId: projectId ?? 'default',
      rgba: built.texture.rgba,
      width: built.texture.width,
      height: built.texture.height,
      wrapMode: 'clamp'
    })
  return new Map<string, THREE.Texture>([[built.texture.id, tex]])
}

export function toPersistedAttachments(
  list: readonly AttachmentEntry[]
): readonly PersistedRigAttachment[] {
  const out: PersistedRigAttachment[] = []
  for (const a of list) {
    const common = {
      targetBone: a.targetBone,
      offset: a.offset,
      rotationDeg: a.rotationDeg,
      scale: a.scale,
      visible: a.visible
    }
    if (a.sourceKind === 'project' && a.relativePath.length > 0) {
      out.push({ ...common, sourceKind: 'project', relativePath: a.relativePath })
    } else if (a.sourceKind === 'builtin_preset' && a.builtinPreset) {
      out.push({ ...common, sourceKind: 'builtin_preset', builtinPreset: a.builtinPreset })
    } else if (a.sourceKind === 'primitive_box' && a.primitiveBox) {
      out.push({ ...common, sourceKind: 'primitive_box', primitiveBox: a.primitiveBox })
    }
  }
  return out
}

export async function loadProjectAttachmentEntry(
  ctx: {
    readonly projectId: string | null
    readonly textureCache: GpuTextureCache
    readonly hostDoc: SceneDocument | null
  },
  res: PreviewRigLoadResult,
  spec: {
    readonly targetBone?: string
    readonly offset?: Vec3Tuple
    readonly rotationDeg?: Vec3Tuple
    readonly scale?: Vec3Tuple
    readonly visible?: boolean
  }
): Promise<AttachmentEntry | null> {
  if ((res.assetKind !== 'model' && res.assetKind !== 'bbmodel') || !res.modelText) return null
  const baseDoc = decodeAttachmentDoc(res.assetKind, res.modelText)
  if (!baseDoc) return null
  const doc = mergeContextTextures(baseDoc, res.textures)
  const texturesById = await buildAttachmentTextureMap({
    projectId: ctx.projectId ?? 'default',
    textureCache: ctx.textureCache,
    doc,
    diskTextures: res.textures
  })
  return {
    id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: res.relativePath.split('/').at(-1) ?? res.relativePath,
    sourceKind: 'project',
    filePath: res.filePath,
    relativePath: res.relativePath,
    targetBone: resolveDefaultTargetBone(ctx.hostDoc, spec.targetBone),
    offset: spec.offset ?? [0, 0, 0],
    rotationDeg: spec.rotationDeg ?? [0, 0, 0],
    scale: spec.scale ?? [1, 1, 1],
    visible: spec.visible ?? true,
    doc,
    texturesById
  }
}

export function createProceduralAttachmentEntry(
  ctx: {
    readonly projectId: string | null
    readonly textureCache: GpuTextureCache
    readonly hostDoc: SceneDocument | null
  },
  spec: {
    readonly sourceKind: 'builtin_preset' | 'primitive_box'
    readonly builtinPreset?: BuiltinPropPreset
    readonly primitiveBox?: PrimitiveBoxPropSpec
    readonly targetBone?: string
    readonly offset?: Vec3Tuple
    readonly rotationDeg?: Vec3Tuple
    readonly scale?: Vec3Tuple
    readonly visible?: boolean
  }
): AttachmentEntry {
  const built =
    spec.sourceKind === 'builtin_preset' && spec.builtinPreset
      ? buildBuiltinPropPresetDocument(spec.builtinPreset)
      : buildPrimitiveBoxPropDocument(spec.primitiveBox ?? { size: [2, 16, 2], tipMarker: true })
  const texturesById = buildProceduralPropTextures(ctx.textureCache, ctx.projectId, built)
  return {
    id: `att_${spec.sourceKind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: built.name,
    sourceKind: spec.sourceKind,
    filePath: '',
    relativePath: '',
    ...(spec.builtinPreset ? { builtinPreset: spec.builtinPreset } : {}),
    ...(spec.primitiveBox ? { primitiveBox: spec.primitiveBox } : {}),
    targetBone: resolveDefaultTargetBone(ctx.hostDoc, spec.targetBone, built.defaultTargetBone),
    offset: spec.offset ?? [0, 0, 0],
    rotationDeg: spec.rotationDeg ?? [0, 0, 0],
    scale: spec.scale ?? [1, 1, 1],
    visible: spec.visible ?? true,
    doc: built.doc,
    texturesById
  }
}
