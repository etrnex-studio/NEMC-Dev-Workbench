/** 预览载体骨骼附着模型状态管理：支持项目/外部/内置武器预设/简易盒挂件加载、纹理注入与本地偏好持久化。 */
import {
  buildPrimitiveBoxPropDocument,
  type BuiltinPropPreset,
  type PrimitiveBoxPropSpec,
  type SceneDocument
} from '@workbench/mc-model-anim-engine'
import { computed, ref, watch, type Ref } from 'vue'
import type { ExternalPreviewModelResult } from '../../../../../../../../shared/dto/studio-editor'
import { useRequest } from '../../../../../../composables/use-request'
import { studioEditorApi } from '../../../../studio-editor-api'
import type { GpuTextureCache } from '../../rendering'
import type { AttachmentEntry } from './display-scene-builder'
import {
  normalizePrefRelativePath,
  readPreviewPrefsEntry,
  writePreviewPrefsEntry,
  type PersistedRigAttachment
} from './preview-rig-ranking'
import {
  buildAttachmentTextureMap,
  buildProceduralPropTextures,
  collectOrderedHostBones,
  createProceduralAttachmentEntry,
  decodeAttachmentDoc,
  loadProjectAttachmentEntry,
  resolveDefaultTargetBone,
  toPersistedAttachments
} from './rig-attachment-loaders'

export { buildProceduralPropTextures }

export interface UseRigAttachmentsOptions {
  readonly projectId: Ref<string | null>
  readonly hostRelativePath: Ref<string | null>
  readonly windowId: () => string | null
  readonly textureCache: GpuTextureCache
  readonly hostDoc: Ref<SceneDocument | null>
  readonly projectFiles: Ref<
    readonly { readonly filePath: string; readonly relativePath: string }[]
  >
}

interface AttachmentRuntimeState {
  readonly opts: UseRigAttachmentsOptions
  readonly run: ReturnType<typeof useRequest>['run']
  readonly attachments: Ref<readonly AttachmentEntry[]>
  readonly loading: Ref<boolean>
  restoreSeq: number
}

type AttachmentUpdatePatch = Partial<
  Pick<
    AttachmentEntry,
    'targetBone' | 'offset' | 'rotationDeg' | 'scale' | 'visible' | 'primitiveBox'
  >
>

const loaderCtxOf = (opts: UseRigAttachmentsOptions) => ({
  projectId: opts.projectId.value,
  textureCache: opts.textureCache,
  hostDoc: opts.hostDoc.value
})

function persistAttachmentsState(st: AttachmentRuntimeState): void {
  writePreviewPrefsEntry(st.opts.projectId.value, st.opts.hostRelativePath.value, {
    attachments: toPersistedAttachments(st.attachments.value)
  })
}

async function addProjectAtt(
  st: AttachmentRuntimeState,
  filePath: string,
  targetBone?: string
): Promise<AttachmentEntry | null> {
  const pid = st.opts.projectId.value
  if (!pid) return null
  st.loading.value = true
  try {
    const res = await st.run(() => studioEditorApi.loadPreviewRig(pid, filePath))
    const entry = res
      ? await loadProjectAttachmentEntry(loaderCtxOf(st.opts), res, { targetBone })
      : null
    if (!entry) return null
    st.attachments.value = [...st.attachments.value, entry]
    persistAttachmentsState(st)
    return entry
  } finally {
    st.loading.value = false
  }
}

async function addExternalResultAtt(
  st: AttachmentRuntimeState,
  res: ExternalPreviewModelResult,
  targetBone?: string
): Promise<AttachmentEntry | null> {
  const doc = decodeAttachmentDoc(res.assetKind, res.text)
  if (!doc) return null
  const texturesById = await buildAttachmentTextureMap({
    projectId: st.opts.projectId.value ?? 'external',
    textureCache: st.opts.textureCache,
    doc,
    diskTextures: []
  })
  const entry: AttachmentEntry = {
    id: `att_ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name: res.name,
    sourceKind: 'external',
    filePath: '',
    relativePath: res.name,
    targetBone: resolveDefaultTargetBone(st.opts.hostDoc.value, targetBone),
    offset: [0, 0, 0],
    rotationDeg: [0, 0, 0],
    scale: [1, 1, 1],
    visible: true,
    doc,
    texturesById
  }
  st.attachments.value = [...st.attachments.value, entry]
  return entry
}

async function loadSavedAttachment(
  st: AttachmentRuntimeState,
  pid: string,
  saved: PersistedRigAttachment
): Promise<AttachmentEntry | null> {
  if (saved.sourceKind === 'builtin_preset' && saved.builtinPreset) {
    return createProceduralAttachmentEntry(loaderCtxOf(st.opts), {
      ...saved,
      sourceKind: 'builtin_preset',
      builtinPreset: saved.builtinPreset
    })
  }
  if (saved.sourceKind === 'primitive_box' && saved.primitiveBox) {
    return createProceduralAttachmentEntry(loaderCtxOf(st.opts), {
      ...saved,
      sourceKind: 'primitive_box',
      primitiveBox: saved.primitiveBox
    })
  }
  if (!saved.relativePath) return null
  const normSaved = normalizePrefRelativePath(saved.relativePath)
  const matched = st.opts.projectFiles.value.find(
    (f) => normalizePrefRelativePath(f.relativePath) === normSaved
  )
  if (!matched) return null
  const res = await st.run(() => studioEditorApi.loadPreviewRig(pid, matched.filePath))
  return res ? loadProjectAttachmentEntry(loaderCtxOf(st.opts), res, saved) : null
}

async function restoreAttachmentsFromPrefs(st: AttachmentRuntimeState): Promise<void> {
  const seq = ++st.restoreSeq
  const pid = st.opts.projectId.value
  const rel = st.opts.hostRelativePath.value
  st.attachments.value = []
  const pref = pid && rel ? readPreviewPrefsEntry(pid, rel) : null
  if (!pid || !pref?.attachments?.length) {
    st.loading.value = false
    return
  }
  st.loading.value = true
  try {
    const restored: AttachmentEntry[] = []
    for (const saved of pref.attachments) {
      if (seq !== st.restoreSeq) return
      const entry = await loadSavedAttachment(st, pid, saved)
      if (entry) restored.push(entry)
    }
    if (seq === st.restoreSeq) st.attachments.value = restored
  } finally {
    if (seq === st.restoreSeq) st.loading.value = false
  }
}

function applyAttachmentPatch(
  st: AttachmentRuntimeState,
  cur: AttachmentEntry,
  patch: AttachmentUpdatePatch
): AttachmentEntry {
  if (cur.sourceKind === 'primitive_box' && patch.primitiveBox) {
    const built = buildPrimitiveBoxPropDocument(patch.primitiveBox)
    const texturesById = buildProceduralPropTextures(
      st.opts.textureCache,
      st.opts.projectId.value,
      built
    )
    return { ...cur, ...patch, name: built.name, doc: built.doc, texturesById }
  }
  return { ...cur, ...patch }
}

function appendProceduralAtt(
  st: AttachmentRuntimeState,
  spec: Parameters<typeof createProceduralAttachmentEntry>[1]
): AttachmentEntry {
  const entry = createProceduralAttachmentEntry(loaderCtxOf(st.opts), spec)
  st.attachments.value = [...st.attachments.value, entry]
  persistAttachmentsState(st)
  return entry
}

async function pickAndAddExternal(
  st: AttachmentRuntimeState,
  bone?: string
): Promise<AttachmentEntry | null> {
  const wid = st.opts.windowId()
  if (!wid) return null
  st.loading.value = true
  try {
    const res = await st.run(() => studioEditorApi.pickExternalPreviewModel(wid))
    return res ? await addExternalResultAtt(st, res, bone) : null
  } finally {
    st.loading.value = false
  }
}

function buildAttachmentActions(st: AttachmentRuntimeState) {
  const updateAttachment = (id: string, patch: AttachmentUpdatePatch): void => {
    st.attachments.value = st.attachments.value.map((a) =>
      a.id === id ? applyAttachmentPatch(st, a, patch) : a
    )
    persistAttachmentsState(st)
  }
  return {
    addProjectAttachment: (fp: string, bone?: string) => addProjectAtt(st, fp, bone),
    addBuiltinPresetAttachment: (preset: BuiltinPropPreset, targetBone?: string) =>
      appendProceduralAtt(st, { sourceKind: 'builtin_preset', builtinPreset: preset, targetBone }),
    addPrimitiveBoxAttachment: (spec: PrimitiveBoxPropSpec, targetBone?: string) =>
      appendProceduralAtt(st, { sourceKind: 'primitive_box', primitiveBox: spec, targetBone }),
    addExternalFromResult: (res: ExternalPreviewModelResult, bone?: string) =>
      addExternalResultAtt(st, res, bone),
    addExternalAttachment: (bone?: string) => pickAndAddExternal(st, bone),
    updateAttachment,
    toggleAttachmentVisible: (id: string): void => {
      const cur = st.attachments.value.find((a) => a.id === id)
      if (cur) updateAttachment(id, { visible: !cur.visible })
    },
    removeAttachment: (id: string): void => {
      st.attachments.value = st.attachments.value.filter((a) => a.id !== id)
      persistAttachmentsState(st)
    },
    setAttachments: (next: readonly AttachmentEntry[]): void => {
      st.attachments.value = next
      persistAttachmentsState(st)
    },
    restoreFromPrefs: () => restoreAttachmentsFromPrefs(st)
  }
}

/** 创建主视口骨骼附着模型控制器，管理项目/内置预设/简易盒挂件增删改、纹理注入与本地偏好恢复。 */
export function useRigAttachments(opts: UseRigAttachmentsOptions) {
  const { run } = useRequest()
  const st: AttachmentRuntimeState = {
    opts,
    run,
    attachments: ref<readonly AttachmentEntry[]>([]),
    loading: ref(false),
    restoreSeq: 0
  }
  watch(
    () => [opts.projectId.value, opts.hostRelativePath.value] as const,
    () => void restoreAttachmentsFromPrefs(st),
    { immediate: true }
  )
  return {
    attachments: st.attachments,
    loading: st.loading,
    availableBones: computed(() => collectOrderedHostBones(opts.hostDoc.value)),
    ...buildAttachmentActions(st)
  }
}
