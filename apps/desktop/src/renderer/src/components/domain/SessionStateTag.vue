<script setup lang="ts">
/** 会话状态标签：状态到外观的映射只在这里维护。session 为 null 表示未登录。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import type { SessionState, SessionView } from '../../../../shared/dto/accounts'

const props = defineProps<{ session: SessionView | null; size?: 'tiny' | 'small' }>()
const { t } = useI18n()

const TYPES: Record<SessionState, 'success' | 'info' | 'warning' | 'error' | 'default'> = {
  active: 'success',
  checking: 'info',
  expired: 'warning',
  restricted: 'error',
  unknown: 'default'
}

const type = computed(() => (props.session ? TYPES[props.session.state] : 'default'))
const label = computed(() => {
  const session = props.session
  if (!session) return t('shell.platformStates.none')
  if (session.state === 'restricted' && session.restriction) {
    return t(`session.restrictions.${session.restriction}`)
  }
  return t(`session.states.${session.state}`)
})
</script>

<template>
  <NTag :type="type" :size="size ?? 'small'" :bordered="false" round>
    <template #icon><span class="dot" /></template>
    {{ label }}
  </NTag>
</template>

<style scoped>
.dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
</style>
