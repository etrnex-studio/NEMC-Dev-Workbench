<script setup lang="ts">
/** 添加包：种类（按项目类型）、名称与文件夹名；文件夹名默认由名称生成，改过后不再跟随名称。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NForm, NFormItem, NInput, NTab, NTabs } from 'naive-ui'
import { PROJECT_KINDS, type PackKind } from '@workbench/shared'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import AppDialog from '../../../../../components/base/AppDialog.vue'
import { defaultFolder, FOLDER_MAX, folderValid, layoutOf, packTarget } from './pack-layout'

interface AddPackInput {
  readonly kind: PackKind
  readonly name: string
  readonly folder: string
}

const NAME_MAX = 100

const props = defineProps<{ show: boolean; busy: boolean; project: ProjectDetail }>()
const emit = defineEmits<{ close: []; submit: [input: AddPackInput] }>()
const { t } = useI18n()

const kinds = computed<readonly PackKind[]>(() =>
  props.project.type ? PROJECT_KINDS[props.project.type].packKinds : ['behavior', 'resource']
)
const layout = computed(() => layoutOf(props.project))
const paths = computed(() => new Set(props.project.packs.map((p) => p.path)))
const kind = ref<PackKind>('behavior')
const name = ref('')
const folder = ref('')
const folderEdited = ref(false)

const target = computed(() => packTarget(layout.value, kind.value, folder.value))
const follow = (): void => {
  if (folderEdited.value) return
  const taken = (f: string) => paths.value.has(packTarget(layout.value, kind.value, f))
  folder.value = defaultFolder(name.value, kind.value, taken)
}
watch([name, kind], follow)
watch(
  () => props.show,
  (show) => {
    if (!show) return
    kind.value = kinds.value[0] ?? 'behavior'
    name.value = ''
    folderEdited.value = false
    follow()
  }
)

const setFolder = (value: string): void => {
  folder.value = value
  folderEdited.value = value !== ''
}
const folderError = computed(() => {
  if (!folderValid(folder.value)) return t('projects.info.packs.folderInvalid')
  return paths.value.has(target.value) ? t('projects.info.packs.folderTaken') : ''
})
const valid = computed(() => name.value.trim() !== '' && folderError.value === '')

function submit(): void {
  if (!valid.value || props.busy) return
  emit('submit', { kind: kind.value, name: name.value.trim(), folder: folder.value })
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('projects.info.packs.addTitle')"
    size="sm"
    :mask-closable="false"
    @close="emit('close')"
  >
    <NForm label-placement="top">
      <NFormItem
        :label="t('projects.info.packs.kind')"
        :feedback="kinds.length < 2 ? t('projects.info.packs.kindFixed') : undefined"
      >
        <NTabs
          :value="kind"
          type="segment"
          size="small"
          class="segment"
          @update:value="(v: PackKind) => (kind = v)"
        >
          <NTab v-for="k in kinds" :key="k" :name="k">{{ t(`projects.packKinds.${k}`) }}</NTab>
        </NTabs>
      </NFormItem>
      <NFormItem :label="t('projects.info.packs.name')" required>
        <NInput
          v-model:value="name"
          :maxlength="NAME_MAX"
          :placeholder="t('projects.info.packs.namePlaceholder')"
        />
      </NFormItem>
      <NFormItem
        :label="t('projects.info.packs.folder')"
        required
        :validation-status="folderError ? 'error' : undefined"
        :feedback="folderError || t('projects.info.packs.folderTarget', { path: target })"
      >
        <NInput :value="folder" class="mono" :maxlength="FOLDER_MAX" @update:value="setFolder" />
      </NFormItem>
    </NForm>
    <template #action>
      <div class="actions">
        <NButton :disabled="busy" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!valid" :loading="busy" @click="submit">
          {{ t('projects.info.packs.add') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.segment {
  width: auto;
}

.mono :deep(input) {
  font-family: var(--nw-mono);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
