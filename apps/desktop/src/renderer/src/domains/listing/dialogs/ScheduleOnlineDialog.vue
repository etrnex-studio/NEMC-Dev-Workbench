<script setup lang="ts">
/**
 * 上架 / 定时上架：勾选“定时上架”后选择日期时间（不能早于今天），按钮随之变为“定时上架”。
 * 只负责收集输入，提交由调用方完成（docs/internal/platform/features/pe-resources.md §0.3）。
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCheckbox, NDatePicker, useMessage } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'
import { startOfDay } from '../../../lib/date-format'

const props = defineProps<{ name: string | null; busy?: boolean }>()
const emit = defineEmits<{ close: []; confirm: [at: number | null] }>()
// 默认插槽放在复选框之前，例如上架管理的内存超标提示
defineSlots<{ default?(): unknown }>()
const { t } = useI18n()
const message = useMessage()
const scheduled = ref(false)
const at = ref<number | null>(null)

const startOfToday = () => startOfDay(Date.now())

function confirm(): void {
  if (scheduled.value && at.value === null)
    return void message.warning(t('listingShell.schedule.needTime'))
  emit('confirm', scheduled.value ? at.value : null)
}

watch(
  () => props.name,
  () => {
    scheduled.value = false
    at.value = null
  }
)
</script>

<template>
  <AppDialog
    :show="name !== null"
    :title="t('listingShell.schedule.title', { name: name ?? '' })"
    size="sm"
    @close="emit('close')"
  >
    <div class="schedule">
      <slot />
      <NCheckbox v-model:checked="scheduled">{{ t('listingShell.schedule.toggle') }}</NCheckbox>
      <Transition name="nw-fade">
        <NDatePicker
          v-if="scheduled"
          v-model:value="at"
          type="datetime"
          format="yyyy-MM-dd HH:mm"
          :is-date-disabled="(ts: number) => ts < startOfToday()"
          clearable
        />
      </Transition>
    </div>
    <template #action>
      <div class="actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton type="primary" :loading="busy" @click="confirm">{{
          t(scheduled ? 'listingShell.schedule.later' : 'listingShell.schedule.now')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.schedule {
  display: grid;
  gap: var(--nw-sp-3);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
