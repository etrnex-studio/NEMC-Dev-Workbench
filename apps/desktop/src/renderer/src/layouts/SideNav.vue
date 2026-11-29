<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NBadge } from 'naive-ui'
import { Bell, PanelLeftClose, PanelLeftOpen, Settings } from 'lucide-vue-next'
import { useBadgesStore } from '../stores/badges.store'
import { useDevPacksStore } from '../stores/devpacks.store'
import { NAV_GROUPS, navOwner } from './nav'
import SideNavAccount from './SideNavAccount.vue'
import SideNavFlyout, { type SideNavFlyoutItem } from './SideNavFlyout.vue'

type FlyoutContent = Omit<SideNavFlyoutItem, 'x' | 'y'>

const props = defineProps<{ collapsed: boolean }>()
const emit = defineEmits<{ toggle: [] }>()

const { t } = useI18n()
const route = useRoute()
const active = computed(() => navOwner(String(route.name ?? '')))
const iconSize = computed(() => (props.collapsed ? 20 : 16))
const badgeStore = useBadgesStore()
const devpacks = useDevPacksStore()
const flyout = ref<SideNavFlyoutItem | null>(null)

// 开发包的提示：未安装、本机有更新的版本、默认版本需处理（docs/architecture/devpacks.md §4）
const hints = computed<Record<string, string | null>>(() => ({ devpacks: devpacks.hint }))
// 网页端在对应子菜单上显示红点：作品活动有新活动、愿望单分析新开放
const dots = computed<Record<string, boolean>>(() => ({
  platformFeatures: badgeStore.badges.reviewActivity,
  analytics: badgeStore.badges.wishlistAnalysis
}))

function hintTone(name: string): 'default' | 'primary' | 'warning' {
  const hint = hints.value[name]
  if (hint === 'update') return 'primary'
  if (hint === 'attention') return 'warning'
  return 'default'
}

function showFlyout(event: MouseEvent | FocusEvent, content: FlyoutContent): void {
  if (!props.collapsed) return
  const target = event.currentTarget
  if (!(target instanceof HTMLElement)) return
  const rect = target.getBoundingClientRect()
  flyout.value = { ...content, x: rect.right + 16, y: rect.top + rect.height / 2 }
}

const hideFlyout = (): void => void (flyout.value = null)

function itemFlyout(name: string, labelKey: string): FlyoutContent {
  const hint = hints.value[name]
  if (hint) return { label: t(labelKey), meta: t(`devpacks.hint.${hint}`), tone: hintTone(name) }
  return { label: t(labelKey) }
}

const messageFlyout = computed<FlyoutContent>(() => {
  const unread = badgeStore.badges.unreadMail
  return unread
    ? { label: t('nav.messages'), meta: t('shell.unreadCount', { n: unread }), tone: 'error' }
    : { label: t('nav.messages') }
})

onMounted(() => {
  badgeStore.start()
  void devpacks.refresh()
})
watch(() => props.collapsed, hideFlyout)
// 离开消息页时刷新未读数
watch(
  active,
  (now, before) => before === 'messages' && now !== 'messages' && void badgeStore.refresh()
)
</script>

<template>
  <nav class="nav" :class="{ 'is-collapsed': collapsed }" @scroll="hideFlyout">
    <SideNavAccount :collapsed="collapsed" @hover="showFlyout" @leave="hideFlyout" />

    <RouterLink
      :to="{ name: 'messages' }"
      class="nav__item nav__item--message"
      :class="{ 'is-active': active === 'messages' }"
      :aria-label="t('nav.messages')"
      @mouseenter="showFlyout($event, messageFlyout)"
      @focus="showFlyout($event, messageFlyout)"
      @mouseleave="hideFlyout"
      @blur="hideFlyout"
    >
      <Bell :size="iconSize" />
      <span v-if="!collapsed">{{ t('nav.messages') }}</span>
      <NBadge
        v-if="!collapsed && badgeStore.badges.unreadMail"
        class="nav__badge"
        :value="badgeStore.badges.unreadMail"
        :max="99"
      />
      <i v-else-if="collapsed && badgeStore.badges.unreadMail" class="nav__corner-dot is-error" />
    </RouterLink>

    <template v-for="group in NAV_GROUPS" :key="group.label">
      <div v-if="!collapsed" class="nav__group">
        <span>{{ t(group.label) }}</span>
        <small v-if="group.web">{{ t('nav.webTag') }}</small>
      </div>
      <div v-else class="nav__divider" aria-hidden="true" />
      <RouterLink
        v-for="item in group.items.filter((i) => !i.hidden)"
        :key="item.name"
        :to="{ name: item.name }"
        class="nav__item"
        :class="{ 'is-active': active === item.name }"
        :aria-label="t(item.label)"
        @mouseenter="showFlyout($event, itemFlyout(item.name, item.label))"
        @focus="showFlyout($event, itemFlyout(item.name, item.label))"
        @mouseleave="hideFlyout"
        @blur="hideFlyout"
      >
        <component :is="item.icon" :size="iconSize" />
        <span v-if="!collapsed">{{ t(item.label) }}</span>
        <template v-if="!collapsed">
          <i v-if="dots[item.name]" class="nav__dot" />
          <em v-else-if="hints[item.name]" class="nav__hint" :class="`is-${hints[item.name]}`">{{
            t(`devpacks.hint.${hints[item.name]}`)
          }}</em>
        </template>
        <template v-else>
          <i v-if="dots[item.name]" class="nav__corner-dot is-error" />
          <i
            v-else-if="hints[item.name]"
            class="nav__corner-dot"
            :class="`is-${hintTone(item.name)}`"
          />
        </template>
      </RouterLink>
    </template>

    <div class="nav__foot">
      <RouterLink
        :to="{ name: 'settings' }"
        class="nav__item"
        :class="{ 'is-active': active === 'settings' }"
        :aria-label="t('nav.settings')"
        @mouseenter="showFlyout($event, { label: t('nav.settings') })"
        @focus="showFlyout($event, { label: t('nav.settings') })"
        @mouseleave="hideFlyout"
        @blur="hideFlyout"
      >
        <Settings :size="iconSize" />
        <span v-if="!collapsed">{{ t('nav.settings') }}</span>
      </RouterLink>
      <button
        type="button"
        class="nav__item nav__toggle"
        :aria-label="t(collapsed ? 'shell.expandNav' : 'shell.collapseNav')"
        :aria-expanded="!collapsed"
        @click="emit('toggle')"
        @mouseenter="
          showFlyout($event, { label: t('shell.expandNav'), meta: t('shell.collapseShortcut') })
        "
        @focus="
          showFlyout($event, { label: t('shell.expandNav'), meta: t('shell.collapseShortcut') })
        "
        @mouseleave="hideFlyout"
        @blur="hideFlyout"
      >
        <PanelLeftOpen v-if="collapsed" :size="iconSize" />
        <PanelLeftClose v-else :size="iconSize" />
        <span v-if="!collapsed">{{ t('shell.collapseNav') }}</span>
        <kbd v-if="!collapsed" class="nav__kbd">{{ t('shell.collapseShortcut') }}</kbd>
      </button>
    </div>

    <SideNavFlyout :item="flyout" />
  </nav>
</template>

<style scoped>
.nav {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 8px;
  overflow-x: hidden;
  overflow-y: auto;
  background: var(--nw-bg-base);
  border-right: 1px solid var(--nw-border);
}

.nav.is-collapsed {
  align-items: center;
  gap: 4px;
  padding: 12px 10px;
}

.nav__group {
  display: flex;
  justify-content: space-between;
  margin: 12px 10px 4px;
  font-size: var(--nw-fs-xs);
  font-weight: 600;
  color: var(--nw-text-3);
}

.nav__group small {
  font-weight: 400;
}

.nav__divider {
  width: 24px;
  height: 1px;
  margin: 6px 0;
  background: var(--nw-border);
  flex: none;
}

.nav__item {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  height: 32px;
  padding: 0 10px;
  border-radius: var(--nw-radius-md);
  color: var(--nw-text-2);
  text-decoration: none;
  white-space: nowrap;
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease);
}

.nav.is-collapsed .nav__item {
  width: 40px;
  height: 40px;
  padding: 0;
  justify-content: center;
  border-radius: var(--nw-radius-lg);
}

.nav__toggle {
  width: 100%;
  border: 0;
  background: transparent;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.nav__item:hover,
.nav__item.is-active {
  background: var(--nw-bg-raised);
  color: var(--nw-text);
}

.nav__item:active {
  background: var(--nw-bg-strong);
}

/* 选中指示条从中间展开，切换时有连续感 */
.nav__item::before {
  content: '';
  position: absolute;
  left: -8px;
  top: 7px;
  bottom: 7px;
  width: 3px;
  border-radius: 0 3px 3px 0;
  background: var(--nw-primary);
  transform: scaleY(0);
  transition: transform var(--nw-dur) var(--nw-ease-out);
}

.nav.is-collapsed .nav__item::before {
  left: -12px;
  top: 9px;
  bottom: 9px;
}

.nav__item.is-active::before {
  transform: scaleY(1);
}

.nav__item svg {
  flex: none;
  transition:
    color var(--nw-dur) var(--nw-ease),
    transform var(--nw-dur-fast) var(--nw-ease);
}

.nav__item:hover svg {
  transform: translateX(1px);
}

.nav.is-collapsed .nav__item:hover svg {
  transform: scale(1.08);
}

.nav__item.is-active svg {
  color: var(--nw-primary-hover);
}

.nav__badge {
  margin-left: auto;
}

.nav__dot {
  width: 6px;
  height: 6px;
  margin-left: auto;
  border-radius: 50%;
  background: var(--nw-error);
  animation: nw-rise var(--nw-dur-slow) var(--nw-ease-out) both;
}

.nav__corner-dot {
  position: absolute;
  top: 7px;
  right: 7px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--nw-text-3);
}

.nav__corner-dot.is-primary {
  background: var(--nw-primary-hover);
}

.nav__corner-dot.is-warning {
  background: var(--nw-warning);
}

.nav__corner-dot.is-error {
  background: var(--nw-error);
}

.nav__hint {
  margin-left: auto;
  padding: 0 6px;
  border-radius: var(--nw-radius-sm);
  font-size: var(--nw-fs-xs);
  font-style: normal;
  line-height: 18px;
  color: var(--nw-text-2);
  background: var(--nw-bg-strong);
  animation: nw-rise var(--nw-dur-slow) var(--nw-ease-out) both;
}

.nav__hint.is-update {
  color: var(--nw-primary-hover);
  background: var(--nw-primary-soft);
}

.nav__hint.is-attention {
  color: var(--nw-warning);
  background: var(--nw-warning-soft);
}

.nav__item--message {
  margin: 6px 0 2px;
  border: 1px solid var(--nw-border);
  background: var(--nw-bg-panel);
}

.nav__foot {
  margin-top: auto;
  padding-top: 12px;
  display: grid;
  gap: 4px;
}

.nav.is-collapsed .nav__foot {
  justify-items: center;
}

.nav__kbd {
  margin-left: auto;
  padding: 1px 5px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-sm);
  color: var(--nw-text-3);
  font: var(--nw-fs-xs) var(--nw-mono);
}
</style>
