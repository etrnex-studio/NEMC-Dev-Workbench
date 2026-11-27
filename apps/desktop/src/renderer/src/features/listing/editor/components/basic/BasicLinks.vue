<script setup lang="ts">
/** 基本信息中的关联项：官方联动、模组标签、前置模组。 */
import { isOk } from '@workbench/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCheckbox, NCheckboxGroup, NFormItem, NSelect, NTooltip } from 'naive-ui'
import { CircleHelp } from 'lucide-vue-next'
import { useEditorState } from '../../composables/use-editor-state'
import { editorApi } from '../../editor-api'
import FieldNote from '../shell/FieldNote.vue'
import YesNo from '../shell/YesNo.vue'
import RemoteSelect, { type RemoteOption } from './RemoteSelect.vue'
import TagPicker from './TagPicker.vue'

const { t } = useI18n()
const { env, form, vis, fieldProps } = useEditorState()

const jointOptions = computed(() => env.ctx.joint.map((j) => ({ label: j.show, value: j.name })))
const joint = computed(() => env.ctx.joint.find((j) => j.name === form.jointName))

/** 换联动内容时清空已选类型。 */
function pickJoint(name: string): void {
  form.jointName = name
  form.jointTags = []
}

async function searchPrerequisites(keyword: string): Promise<RemoteOption[]> {
  const result = await editorApi.searchPrerequisites(keyword)
  return isOk(result) ? [...result.value] : []
}
</script>

<template>
  <template v-if="vis.joint">
    <NFormItem :label="t('editor.basic.joint')">
      <YesNo v-model:value="form.jointActivity" />
    </NFormItem>
    <Transition name="nw-fade">
      <div v-if="form.jointActivity">
        <NFormItem :label="t('editor.basic.jointName')" required v-bind="fieldProps('jointName')">
          <NSelect
            :value="form.jointName || null"
            :options="jointOptions"
            @update:value="pickJoint"
          />
        </NFormItem>
        <NFormItem :label="t('editor.basic.jointTags')" required v-bind="fieldProps('jointTags')">
          <NCheckboxGroup v-model:value="form.jointTags">
            <NCheckbox v-for="tag in joint?.tags ?? []" :key="tag.value" :value="tag.value">
              {{ tag.label }}
            </NCheckbox>
          </NCheckboxGroup>
        </NFormItem>
      </div>
    </Transition>
  </template>
  <NFormItem v-if="vis.tags">
    <template #label>
      <span class="label">
        {{ t('editor.basic.tags') }}
        <NTooltip :style="{ maxWidth: '320px' }">
          <template #trigger><CircleHelp :size="13" /></template>
          {{ t('editor.basic.tagsTip') }}
        </NTooltip>
      </span>
    </template>
    <TagPicker v-model:value="form.tags" :library="env.ctx.tagLibrary" />
  </NFormItem>
  <NFormItem v-if="vis.prerequisite" :label="t('editor.basic.prerequisite')">
    <div class="stack">
      <RemoteSelect
        v-model:value="form.prerequisite"
        :search="searchPrerequisites"
        :placeholder="t('editor.basic.prerequisitePlaceholder')"
      />
      <FieldNote :text="t('editor.basic.prerequisiteNote')" />
    </div>
  </NFormItem>
</template>

<style scoped>
.stack {
  display: grid;
  gap: var(--nw-sp-1);
  width: 100%;
}

.label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
</style>
