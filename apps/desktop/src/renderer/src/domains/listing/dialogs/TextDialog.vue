<script setup lang="ts">
/** 只读文本弹窗：下架反馈、畅玩计划协议；平台 HTML 已在主进程转成纯文本。 */
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import type { TextShow } from '../actions/use-listing-dialogs'

defineProps<{ text: TextShow | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <AppDialog :show="text !== null" :title="text?.title ?? ''" size="lg" @close="emit('close')">
    <div class="text nw-selectable">
      <p class="text__body">{{ text?.body }}</p>
      <small v-if="text?.footnote" class="text__foot">{{ text.footnote }}</small>
    </div>
    <template #action>
      <div class="actions">
        <NButton type="primary" @click="emit('close')">{{ t('listing.confirm.ok') }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.text {
  display: grid;
  gap: var(--nw-sp-3);
}

.text__body {
  margin: 0;
  white-space: pre-wrap;
  line-height: 1.7;
}

.text__foot {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
