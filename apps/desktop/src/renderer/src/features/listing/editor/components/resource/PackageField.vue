<script setup lang="ts">
/** 资源包：最多 1 个，格式与宽高限制按类别，上限 2048MB（拖入 512MB）；上传后可选“提升版本”；先行版不上传资源包。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NFormItem } from 'naive-ui'
import { Package } from 'lucide-vue-next'
import type { EditorUpload } from '../../../../../../../shared/dto/editor'
import { sizeText } from '../../../../../../../shared/editor-package'
import UploadSlot from '../../../../../components/domain/UploadSlot.vue'
import { useEditorState } from '../../composables/use-editor-state'
import { useLinkedProject } from '../../composables/project-link-key'
import { useUploads } from '../../composables/use-uploads'
import { formPackageRule, packageCategory } from '../../../../../../../shared/editor'
import FieldNote from '../shell/FieldNote.vue'
import YesNo from '../shell/YesNo.vue'

// 与主进程一致：点击选择与拖入框内的上限（MB）
const PACK_MB = 2048
const DROP_MB = 512

const { t } = useI18n()
const { env, form, vis, fieldProps, link } = useEditorState()
const linked = useLinkedProject()
const uploads = useUploads()
const ea = computed(() => vis.value.ea && form.ea)
const rule = computed(() => formPackageRule(form, env))

/** 上传框下方的限制说明，顺序与网页端相同：宽高、格式、大小。 */
const notes = computed(() => {
  const r = rule.value
  const lines: string[] = []
  if (r.ltSize) lines.push(t('editor.resource.packBelow', { size: sizeText([r.ltSize]) }))
  if (r.gtSize) lines.push(t('editor.resource.packAbove', { size: sizeText([r.gtSize]) }))
  if (r.eqSize.length) lines.push(t('editor.resource.packFixed', { sizes: sizeText(r.eqSize) }))
  lines.push(t('editor.resource.packFormats', { list: r.formats }))
  lines.push(t('editor.resource.packSize', { size: PACK_MB, drop: DROP_MB }))
  return lines.join('\n')
})

function apply(upload: EditorUpload | undefined): void {
  if (!upload) return
  form.pack = {
    ref: { kind: 'upload', uploadId: upload.uploadId },
    name: upload.fileName,
    addVersion: true
  }
}

const pick = async () => apply(await uploads.pack(packageCategory(form, env)))
const drop = async (file: File) => apply(await uploads.packDrop(file, packageCategory(form, env)))
</script>

<template>
  <NFormItem :label="t('editor.resource.pack')" :required="!ea" v-bind="fieldProps('pack')">
    <div class="pack">
      <FieldNote v-if="ea" :text="t('editor.resource.packEa')" />
      <template v-else>
        <UploadSlot
          kind="file"
          droppable
          :accept="rule.extensions"
          :file-name="form.pack?.name ?? ''"
          :loading="uploads.busy.value === 'pack'"
          @pick="pick"
          @drop="drop"
          @remove="form.pack = null"
        />
        <NButton
          v-if="link && linked"
          size="small"
          :loading="linked.packing.value"
          :disabled="uploads.busy.value !== null"
          @click="linked.pack"
        >
          <template #icon><Package :size="14" /></template>
          {{ t('editor.project.pack', { name: link.name }) }}
        </NButton>
        <div v-if="form.pack" class="pack__row">
          <span class="pack__label">{{ t('editor.resource.addVersion') }}</span>
          <YesNo v-model:value="form.pack.addVersion" />
        </div>
        <FieldNote :text="notes" />
      </template>
    </div>
  </NFormItem>
</template>

<style scoped>
.pack {
  display: grid;
  justify-items: center;
  gap: var(--nw-sp-2);
  width: 100%;
}

.pack__row {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.pack__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
