<script setup lang="ts">
/** 上架设置：上过架的组件可以申请弱下架，选“是”时原因必填，改回“否”清空原因。 */
import { useI18n } from 'vue-i18n'
import { NForm, NFormItem, NInput } from 'naive-ui'
import { useEditorState } from '../../composables/use-editor-state'
import YesNo from '../shell/YesNo.vue'

const { t } = useI18n()
const { form, fieldProps } = useEditorState()

function setWeak(value: boolean): void {
  form.weakOffline = value
  if (!value) form.weakOfflineReason = ''
}
</script>

<template>
  <NForm label-placement="left" label-width="180" size="small" class="form">
    <NFormItem>
      <template #label>{{ t('editor.online.weakOffline') }}</template>
      <YesNo :value="form.weakOffline" @update:value="setWeak" />
    </NFormItem>
    <Transition name="nw-fade">
      <NFormItem
        v-if="form.weakOffline"
        :label="t('editor.online.reason')"
        required
        v-bind="fieldProps('weakReason')"
      >
        <NInput
          v-model:value="form.weakOfflineReason"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 5 }"
          :maxlength="2000"
          :placeholder="t('editor.online.reasonPlaceholder')"
        />
      </NFormItem>
    </Transition>
  </NForm>
</template>
