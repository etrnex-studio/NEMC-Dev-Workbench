<script setup lang="ts">
/** 开启强制解禁权限的二次风险确认弹窗：锁定 10 秒后才可确认，明确由用户自行承担全部风险。 */
import { onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'

const LOCK_SECONDS = 10

const props = defineProps<{ show: boolean; busy?: boolean }>()
const emit = defineEmits<{ confirm: []; close: [] }>()
const { t } = useI18n()

const countdown = ref(LOCK_SECONDS)
let timer: ReturnType<typeof setInterval> | null = null

function clearTimer(): void {
  if (timer !== null) {
    clearInterval(timer)
    timer = null
  }
}

watch(
  () => props.show,
  (open) => {
    clearTimer()
    if (!open) return
    countdown.value = LOCK_SECONDS
    timer = setInterval(() => {
      if (countdown.value <= 1) {
        countdown.value = 0
        clearTimer()
      } else {
        countdown.value -= 1
      }
    }, 1000)
  }
)

onBeforeUnmount(clearTimer)
</script>

<template>
  <AppDialog
    :show="props.show"
    :title="t('mcp.unrestricted.dialogTitle')"
    size="sm"
    :mask-closable="false"
    :auto-focus="false"
    @close="emit('close')"
  >
    <div class="risk">
      <NAlert type="error" :bordered="false" :title="t('mcp.unrestricted.alertTitle')">
        {{ t('mcp.unrestricted.alertBody') }}
      </NAlert>
      <ul class="risk__list">
        <li>{{ t('mcp.unrestricted.pointUnlock') }}</li>
        <li>{{ t('mcp.unrestricted.pointNoPopup') }}</li>
        <li>{{ t('mcp.unrestricted.pointUserRisk') }}</li>
      </ul>
    </div>
    <template #action>
      <div class="risk__actions">
        <NButton @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton
          type="error"
          :disabled="countdown > 0 || props.busy"
          :loading="props.busy"
          @click="emit('confirm')"
        >
          {{
            countdown > 0
              ? t('mcp.unrestricted.confirmLocked', { seconds: countdown })
              : t('mcp.unrestricted.confirm')
          }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.risk {
  display: grid;
  gap: var(--nw-sp-3);
}

.risk__list {
  display: grid;
  gap: var(--nw-sp-2);
  margin: 0;
  padding-left: var(--nw-sp-5);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
  line-height: 1.6;
}

.risk__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
