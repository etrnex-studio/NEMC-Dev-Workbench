/** 渲染器 RPC 挂件增量解析与对账（支持内置武器预设、简易参考盒与项目模型，无 projectId 时仍可用预设/简易盒）。 */
import {
  buildBuiltinPropPresetDocument,
  buildPrimitiveBoxPropDocument,
  hasRenderableSceneNodes,
  type BuiltinPropPreset,
  type PrimitiveBoxPropSpec,
  type SceneDocument
} from '@workbench/mc-model-anim-engine'
import type * as THREE from 'three'
import type {
  ModelAssetTextureBinding,
  SessionAttachmentState
} from '../../../../../../../../shared/dto/studio-editor'
import { studioEditorApi } from '../../../../studio-editor-api'
import type { ExtendedWebGLRendererHost } from '../../rendering'
import type { AttachmentEntry } from '../rig/display-scene-builder'
import { buildProceduralPropTextures } from '../rig/use-rig-attachments'
import { decodeRpcModelDoc } from './scene-codec-bridge'

const normPath = (p?: string | null): string =>
  (p ?? '').replaceAll('\\', '/').replace(/^\.\//, '').toLowerCase()

function sourceKeyOf(item: {
  readonly sourceKind?: string
  readonly filePath?: string
  readonly relativePath?: string
  readonly builtinPreset?: string
  readonly primitiveBox?: unknown
}): string {
  if (item.sourceKind === 'builtin_preset' || item.builtinPreset) {
    return `preset:${item.builtinPreset ?? ''}`
  }
  if (item.sourceKind === 'primitive_box' || item.primitiveBox) {
    return `box:${JSON.stringify(item.primitiveBox ?? null)}`
  }
  return `file:${normPath(item.filePath || item.relativePath)}`
}

function buildSpecsSig(specs: readonly SessionAttachmentState[]): string {
  return JSON.stringify(
    specs.map((s) => [s.id, sourceKeyOf(s), s.targetBone, s.offset, s.rotationDeg, s.scale])
  )
}

function buildEntriesSig(entries: readonly AttachmentEntry[]): string {
  return JSON.stringify(
    entries.map((e) => [e.id, sourceKeyOf(e), e.targetBone, e.offset, e.rotationDeg, e.scale])
  )
}

async function loadAttachmentTextAndTextures(projectId: string, filePath: string) {
  const res = await studioEditorApi.loadPreviewRig(projectId, filePath)
  if (res.kind === 'ok' && res.value.modelText) {
    return {
      modelText: res.value.modelText,
      modelPath: res.value.modelPath ?? filePath,
      bindings: res.value.textures
    }
  }
  const txtRes = await studioEditorApi.readProjectText(projectId, filePath)
  if (txtRes.kind !== 'ok') return null
  return {
    modelText: txtRes.value.text,
    modelPath: txtRes.value.filePath,
    bindings: [] as readonly ModelAssetTextureBinding[]
  }
}

function buildProceduralRpcEntry(opts: {
  readonly projectId: string | null
  readonly webglHost: ExtendedWebGLRendererHost
  readonly spec: SessionAttachmentState
  readonly kind: 'builtin_preset' | 'primitive_box'
  readonly preset?: BuiltinPropPreset
  readonly box?: PrimitiveBoxPropSpec
}): AttachmentEntry {
  const built =
    opts.kind === 'builtin_preset' && opts.preset
      ? buildBuiltinPropPresetDocument(opts.preset)
      : buildPrimitiveBoxPropDocument(opts.box ?? { size: [2, 16, 2], tipMarker: true })
  const texturesById = buildProceduralPropTextures(
    opts.webglHost.textureCache,
    opts.projectId,
    built
  )
  return {
    id: opts.spec.id,
    name: built.name,
    sourceKind: opts.kind,
    filePath: '',
    relativePath: '',
    ...(opts.preset ? { builtinPreset: opts.preset } : {}),
    ...(opts.box ? { primitiveBox: opts.box } : {}),
    targetBone: opts.spec.targetBone,
    offset: [...opts.spec.offset],
    rotationDeg: [...opts.spec.rotationDeg],
    scale: [...opts.spec.scale],
    visible: true,
    doc: built.doc,
    texturesById
  }
}

async function resolveSingleRpcAttachment(opts: {
  readonly projectId: string | null
  readonly webglHost: ExtendedWebGLRendererHost
  readonly spec: SessionAttachmentState
  readonly existing?: AttachmentEntry
  readonly ingestTextures: (
    bindings: readonly ModelAssetTextureBinding[],
    doc: SceneDocument
  ) => Promise<{ readonly threeTextures: ReadonlyMap<string, THREE.Texture> }>
}): Promise<AttachmentEntry | null> {
  const { spec, existing } = opts
  if (existing && sourceKeyOf(existing) === sourceKeyOf(spec)) {
    return {
      ...existing,
      targetBone: spec.targetBone,
      offset: [...spec.offset],
      rotationDeg: [...spec.rotationDeg],
      scale: [...spec.scale],
      visible: true
    }
  }
  if (spec.builtinPreset) {
    return buildProceduralRpcEntry({
      projectId: opts.projectId,
      webglHost: opts.webglHost,
      spec,
      kind: 'builtin_preset',
      preset: spec.builtinPreset
    })
  }
  if (spec.primitiveBox) {
    return buildProceduralRpcEntry({
      projectId: opts.projectId,
      webglHost: opts.webglHost,
      spec,
      kind: 'primitive_box',
      box: spec.primitiveBox
    })
  }
  if (!spec.filePath || !opts.projectId) return null
  const loaded = await loadAttachmentTextAndTextures(opts.projectId, spec.filePath)
  if (!loaded) return null
  const doc = decodeRpcModelDoc(loaded.modelPath, loaded.modelText)
  if (!hasRenderableSceneNodes(doc)) return null
  const tex = await opts.ingestTextures(loaded.bindings, doc)
  return {
    id: spec.id,
    name: spec.filePath.split(/[/\\]/).at(-1) ?? spec.id,
    sourceKind: 'project',
    filePath: spec.filePath,
    relativePath: spec.filePath,
    targetBone: spec.targetBone,
    offset: [...spec.offset],
    rotationDeg: [...spec.rotationDeg],
    scale: [...spec.scale],
    visible: true,
    doc,
    texturesById: tex.threeTextures
  }
}

/** 按主进程权威挂件清单增量对账并构建离屏渲染挂件（避免活动标签页忽略新增/移除挂件竞态）。 */
export async function reconcileRpcAttachments(opts: {
  readonly projectId: string | null
  readonly webglHost: ExtendedWebGLRendererHost
  readonly specs: readonly SessionAttachmentState[]
  readonly existing?: readonly AttachmentEntry[]
  readonly ingestTextures: (
    bindings: readonly ModelAssetTextureBinding[],
    doc: SceneDocument
  ) => Promise<{ readonly threeTextures: ReadonlyMap<string, THREE.Texture> }>
}): Promise<readonly AttachmentEntry[]> {
  if (opts.existing && buildEntriesSig(opts.existing) === buildSpecsSig(opts.specs)) {
    return opts.existing
  }
  if (opts.specs.length === 0) return []
  const byId = new Map((opts.existing ?? []).map((a) => [a.id, a]))
  const out: AttachmentEntry[] = []
  for (const spec of opts.specs) {
    const entry = await resolveSingleRpcAttachment({
      projectId: opts.projectId,
      webglHost: opts.webglHost,
      spec,
      existing: byId.get(spec.id),
      ingestTextures: opts.ingestTextures
    })
    if (entry) out.push(entry)
  }
  return out
}
