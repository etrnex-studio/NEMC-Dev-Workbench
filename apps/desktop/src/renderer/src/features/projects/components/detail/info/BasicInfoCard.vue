<script setup lang="ts">
/** 基本信息：名称、简介、标签与类型（写在 .mcwb，随仓库同步），以及只读的 ID 与路径；改名不移动目录。 */
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NFormItem, NInput, NSelect } from 'naive-ui'
import { type ProjectDetail, type ProjectType } from '../../../../../../../shared/dto/projects'
import InfoRow from '../../../../../components/base/InfoRow.vue'
import InfoRows from '../../../../../components/base/InfoRows.vue'
import { useProjectInfo } from '../../../composables/use-project-info'
import { typeFamily } from '../../../labels'
import TypeChoice from '../../create/TypeChoice.vue'

/** 与 .mcwb 的校验一致（workspace-core 的 WORKBENCH_LIMITS）。 */
const LIMITS = { name: 64, description: 500, tags: 20, tag: 32 }

const props = defineProps<{ project: ProjectDetail }>()
const emit = defineEmits<{ changed: [detail: ProjectDetail] }>()
const { t } = useI18n()
const info = useProjectInfo(toRef(props, 'project'), (next) => emit('changed', next))

const name = ref('')
const description = ref('')
const tags = ref<string[]>([])
const type = ref<ProjectType | null>(null)
function reset(): void {
  name.value = props.project.name
  description.value = props.project.description
  tags.value = [...props.project.tags]
  type.value = props.project.type
}
// 只能在同一类内切换：地图 ⇄ 联机大厅，附加包 ⇄ 材质包
const typeOptions = computed(() => (props.project.type ? typeFamily(props.project.type) : []))
watch(() => props.project, reset, { immediate: true })

const tagOptions = computed(() => tags.value.map((tag) => ({ label: tag, value: tag })))
const tagsInvalid = computed(
  () => tags.value.length > LIMITS.tags || tags.value.some((tag) => tag.length > LIMITS.tag)
)
const dirty = computed(
  () =>
    name.value.trim() !== props.project.name ||
    description.value.trim() !== props.project.description ||
    tags.value.join('\n') !== props.project.tags.join('\n') ||
    type.value !== props.project.type
)
const valid = computed(() => name.value.trim() !== '' && !tagsInvalid.value)

const updateTags = (next: string[]) =>
  (tags.value = [...new Set(next.map((tag) => tag.trim()).filter(Boolean))])
const save = () =>
  info.saveInfo({
    name: name.value,
    description: description.value,
    tags: tags.value,
    ...(type.value ? { type: type.value } : {})
  })
</script>

<template>
  <NCard :title="t('projects.info.basic.title')">
    <template #header-extra>
      <div class="actions">
        <NButton size="small" quaternary :disabled="!dirty || info.saving.value" @click="reset">
          {{ t('projects.info.revert') }}
        </NButton>
        <NButton
          size="small"
          type="primary"
          :disabled="!dirty || !valid"
          :loading="info.saving.value"
          @click="save"
        >
          {{ t('projects.info.save') }}
        </NButton>
      </div>
    </template>
    <div class="fields">
      <NFormItem
        :label="t('projects.info.basic.name')"
        :feedback="t('projects.info.basic.nameHint')"
        :validation-status="name.trim() ? undefined : 'error'"
      >
        <NInput v-model:value="name" :maxlength="LIMITS.name" show-count />
      </NFormItem>
      <NFormItem :label="t('projects.info.basic.description')" :show-feedback="false">
        <NInput
          v-model:value="description"
          type="textarea"
          :maxlength="LIMITS.description"
          show-count
          :autosize="{ minRows: 3, maxRows: 8 }"
        />
      </NFormItem>
      <NFormItem
        :label="t('projects.info.basic.tags')"
        :feedback="t('projects.info.basic.tagsHint', { count: LIMITS.tags, length: LIMITS.tag })"
        :validation-status="tagsInvalid ? 'error' : undefined"
      >
        <NSelect
          :value="tags"
          :options="tagOptions"
          multiple
          filterable
          tag
          clearable
          :placeholder="t('projects.info.basic.tagsPlaceholder')"
          @update:value="updateTags"
        />
      </NFormItem>
      <NFormItem
        v-if="project.type"
        :label="t('projects.info.basic.type')"
        :feedback="t('projects.info.basic.typeHint')"
      >
        <TypeChoice v-model="type" :options="typeOptions" />
      </NFormItem>
    </div>
    <InfoRows class="readonly">
      <InfoRow :label="t('projects.info.basic.id')">
        <span class="mono">{{ project.id }}</span>
      </InfoRow>
      <InfoRow :label="t('projects.info.basic.path')" :path="project.path" />
    </InfoRows>
  </NCard>
</template>

<style scoped>
.actions {
  display: flex;
  gap: var(--nw-sp-2);
}

.fields {
  display: grid;
  gap: var(--nw-sp-2);
}

.readonly {
  margin-top: var(--nw-sp-3);
}

.mono {
  font-family: var(--nw-mono);
}
</style>
