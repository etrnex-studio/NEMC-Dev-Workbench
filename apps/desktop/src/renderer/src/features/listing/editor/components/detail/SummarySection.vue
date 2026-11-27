<script setup lang="ts">
/** 更新纪要：不超过 200 字，输入时去掉所有空白字符（与网页端一致）。 */
import { useI18n } from 'vue-i18n'
import { NInput } from 'naive-ui'
import { useEditorState } from '../../composables/use-editor-state'

const { t } = useI18n()
const { form } = useEditorState()
</script>

<template>
  <div class="summary">
    <NInput
      :value="form.updateSummary"
      type="textarea"
      :rows="5"
      :maxlength="200"
      show-count
      :placeholder="t('editor.summary.placeholder')"
      @update:value="(v: string) => (form.updateSummary = v.replace(/\s/g, ''))"
    />
  </div>
</template>
