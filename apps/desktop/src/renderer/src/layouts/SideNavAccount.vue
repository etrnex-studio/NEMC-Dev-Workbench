<script setup lang="ts">
/** 侧栏顶部账号块：展开态显示头像、昵称、等级与会话状态；收起态收敛为居中头像大按钮并带状态圆点。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAvatar, NDropdown } from 'naive-ui'
import { ChevronDown, UserRound } from 'lucide-vue-next'
import SessionStateTag from '../components/domain/SessionStateTag.vue'
import { useSessionStore } from '../stores/session.store'
import type { SideNavFlyoutItem } from './SideNavFlyout.vue'
import { useAccountMenu } from './use-account-menu'

type FlyoutContent = Omit<SideNavFlyoutItem, 'x' | 'y'>

const props = defineProps<{ collapsed: boolean }>()
const emit = defineEmits<{
  hover: [event: MouseEvent | FocusEvent, content: FlyoutContent]
  leave: []
}>()

const { t } = useI18n()
const session = useSessionStore()
const menu = useAccountMenu()

const account = computed(() => session.active)
const platformState = computed(() => account.value?.session.state ?? 'none')
const onSelect = (key: string): void => void menu.select(key)

const stateTone = computed<'default' | 'primary' | 'warning' | 'error'>(() => {
  if (platformState.value === 'active') return 'primary'
  if (platformState.value === 'expired' || platformState.value === 'restricted') return 'warning'
  return 'default'
})

function onHover(event: MouseEvent | FocusEvent): void {
  if (!props.collapsed) return
  const label = account.value?.name ?? t('shell.signedOut')
  const meta = account.value ? t(`shell.platformStates.${platformState.value}`) : t('shell.signIn')
  emit('hover', event, { label, meta, tone: stateTone.value })
}
</script>

<template>
  <NDropdown trigger="click" :options="menu.options.value" @select="onSelect">
    <button
      type="button"
      class="account"
      :class="{ 'is-collapsed': collapsed }"
      :aria-label="account?.name ?? t('shell.signedOut')"
      @mouseenter="onHover"
      @focus="onHover"
      @mouseleave="emit('leave')"
      @blur="emit('leave')"
    >
      <span class="account__avatar-wrap">
        <NAvatar
          v-if="account?.avatarUrl"
          :size="collapsed ? 34 : 32"
          :src="account.avatarUrl"
          object-fit="cover"
          class="account__avatar"
        />
        <NAvatar v-else-if="account" :size="collapsed ? 34 : 32" class="account__avatar">{{
          account.name.slice(0, 1)
        }}</NAvatar>
        <span v-else class="account__avatar"><UserRound :size="collapsed ? 18 : 16" /></span>
        <i v-if="collapsed && account" class="account__state-dot" :class="`is-${stateTone}`" />
      </span>
      <template v-if="!collapsed">
        <span class="account__main">
          <b>{{ account?.name ?? t('shell.signedOut') }}</b>
          <span v-if="platformState === 'expired'" class="is-warning">{{
            t('shell.relogin')
          }}</span>
          <span v-else-if="account" class="account__status">
            <span v-if="account.developerLevel" class="account__level">{{
              account.developerLevel
            }}</span>
            <SessionStateTag :session="account.session" size="tiny" />
          </span>
          <span v-else>{{ t('shell.signIn') }}</span>
        </span>
        <ChevronDown :size="14" />
      </template>
    </button>
  </NDropdown>
</template>

<style scoped>
.account {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 6px 8px;
  border: 0;
  border-radius: var(--nw-radius-md);
  background: none;
  color: var(--nw-text-2);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--nw-dur) var(--nw-ease);
}

.account.is-collapsed {
  width: 40px;
  height: 40px;
  padding: 0;
  justify-content: center;
}

.account:hover {
  background: var(--nw-bg-raised);
}

.account__avatar-wrap {
  position: relative;
  display: inline-grid;
  place-items: center;
  flex: none;
}

.account__avatar {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
}

.is-collapsed .account__avatar {
  width: 34px;
  height: 34px;
}

.account__state-dot {
  position: absolute;
  right: -2px;
  bottom: -2px;
  width: 9px;
  height: 9px;
  border: 2px solid var(--nw-bg-base);
  border-radius: 50%;
  background: var(--nw-text-3);
}

.account__state-dot.is-primary {
  background: var(--nw-success);
}

.account__state-dot.is-warning {
  background: var(--nw-warning);
}

.account__main {
  flex: 1;
  min-width: 0;
  display: grid;
  line-height: 1.35;
}

.account__main b {
  color: var(--nw-text);
}

.account__main .n-tag {
  justify-self: start;
}

.account__main > .account__status {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: visible;
}

.account__level {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--nw-text-2);
}

.account__main span.is-warning {
  color: var(--nw-warning);
}

.account__main > span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}
</style>
