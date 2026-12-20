<script setup lang="ts">
/** 审核意见：只在未通过时给出确认按钮，按错误码与正文跳转对应的说明（components.md §4.3.10）。 */
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NSpin } from 'naive-ui'
import type { ListingRowView } from '../../../../../shared/dto/listing'
import AppDialog from '../../../components/base/AppDialog.vue'
import { useLoader } from '../../../composables/use-request'
import { listingApi } from '../listing-api'
import { GUIDE_LINKS } from '../listing-format'

const props = defineProps<{ row: ListingRowView | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const feedback = useLoader(() => listingApi.feedback(props.row?.id ?? ''))

watch(
  () => props.row,
  (row) => {
    feedback.data.value = null
    if (row) void feedback.load()
  }
)

const guideUrl = computed(() => {
  const view = feedback.data.value
  if (!view) return ''
  if (view.guide === 'pack') return view.packGuideUrl
  return view.guide === 'pricing' ? GUIDE_LINKS.pricing : GUIDE_LINKS.suggest
})

function openGuide(): void {
  if (guideUrl.value) void listingApi.openExternal(guideUrl.value)
}
</script>

<template>
  <AppDialog
    :show="row !== null"
    :title="t('listing.dialogs.feedback.title')"
    size="md"
    @close="emit('close')"
  >
    <NSpin :show="feedback.loading.value">
      <p class="feedback nw-selectable">{{ feedback.data.value?.text ?? '' }}</p>
    </NSpin>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('listing.dialogs.feedback.close') }}</NButton>
        <NButton
          v-if="row?.status === 'rejected' && feedback.data.value"
          type="primary"
          :disabled="!guideUrl"
          @click="openGuide"
          >{{ t(`listing.dialogs.feedback.${feedback.data.value.guide}`) }}</NButton
        >
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.feedback {
  min-height: 48px;
  margin: 0;
  white-space: pre-wrap;
  line-height: 1.7;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
