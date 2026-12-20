<script setup lang="ts">
/** 编辑页头部：面包屑、标题、状态与组件 ID；演示账号可以切换新旧两版表单。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NRadioButton, NRadioGroup, NTag, NTooltip } from 'naive-ui'
import PageHeader from '../../../../../components/base/PageHeader.vue'
import { useEditorState } from '../../composables/use-editor-state'
import type { Variant } from '../../model/form'

const emit = defineEmits<{ variant: [value: Variant] }>()
const { t } = useI18n()
const { env, form } = useEditorState()
const item = env.item

const TAG_TYPE: Readonly<Record<string, 'success' | 'error' | 'info' | 'warning' | 'default'>> = {
  online: 'success',
  accept: 'success',
  reject: 'error',
  reviewing: 'info',
  appoint_online: 'warning'
}
const KNOWN = ['online', 'accept', 'reject', 'reviewing', 'init', 'appoint_online', 'self_test']
const status = computed(() => {
  const s = item?.status ?? ''
  return KNOWN.includes(s) ? t(`editor.status.${s}`) : t('editor.status.processing')
})
const title = computed(
  () => form.name.trim() || t(item ? 'editor.page.titleEdit' : 'editor.page.titleNew')
)
</script>

<template>
  <PageHeader
    :title="title"
    :crumbs="[
      t('nav.groups.works'),
      t('nav.listing'),
      t(item ? 'editor.page.crumbEdit' : 'editor.page.crumbNew')
    ]"
  >
    <template #meta>
      <template v-if="item">
        <NTag size="small" :bordered="false" :type="TAG_TYPE[item.status] ?? 'default'">{{
          status
        }}</NTag>
        <span class="nw-selectable">{{ t('editor.page.itemId', { id: item.itemId }) }}</span>
      </template>
      <span v-else>{{ t('editor.page.newMeta') }}</span>
    </template>
    <template #actions>
      <NTooltip v-if="env.ctx.demo">
        <template #trigger>
          <NRadioGroup
            :value="env.variant"
            size="small"
            @update:value="(v: Variant) => emit('variant', v)"
          >
            <NRadioButton value="new">{{ t('editor.page.variantNew') }}</NRadioButton>
            <NRadioButton value="legacy">{{ t('editor.page.variantLegacy') }}</NRadioButton>
          </NRadioGroup>
        </template>
        {{ t('editor.page.variantHint') }}
      </NTooltip>
    </template>
  </PageHeader>
</template>
