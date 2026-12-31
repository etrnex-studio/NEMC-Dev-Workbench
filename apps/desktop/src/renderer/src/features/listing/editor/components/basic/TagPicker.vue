<script setup lang="ts">
/** 模组标签：从标签库搜索或输入自定义标签；最多 5 个，每个按“字符数 + 汉字数”不超过 12。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSelect, useMessage } from 'naive-ui'
import { TAG_LENGTH, TAG_LIMIT, tagLength } from '../../../../../../../shared/editor'

const props = defineProps<{ value: string[]; library: readonly string[] }>()
const emit = defineEmits<{ 'update:value': [value: string[]] }>()
const { t } = useI18n()
const message = useMessage()

const options = computed(() =>
  [...new Set([...props.library, ...props.value])].map((tag) => ({ label: tag, value: tag }))
)

function update(next: string[]): void {
  const cleaned = next.map((tag) => tag.trim()).filter(Boolean)
  if (cleaned.length > TAG_LIMIT) return void message.error(t('editor.basic.tagsMax'))
  if (cleaned.some((tag) => tagLength(tag) > TAG_LENGTH))
    return void message.error(t('editor.basic.tagsLength'))
  emit('update:value', [...new Set(cleaned)])
}
</script>

<template>
  <NSelect
    :value="value"
    :options="options"
    multiple
    filterable
    tag
    clearable
    :placeholder="t('editor.basic.tagsPlaceholder')"
    @update:value="update"
  />
</template>
