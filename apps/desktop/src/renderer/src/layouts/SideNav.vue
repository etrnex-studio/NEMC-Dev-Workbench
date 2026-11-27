<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NAvatar, NBadge, NDropdown } from 'naive-ui'
import { Bell, ChevronDown, Settings, UserRound } from 'lucide-vue-next'
import SessionStateTag from '../components/domain/SessionStateTag.vue'
import { useBadgesStore } from '../stores/badges.store'
import { useDevPacksStore } from '../stores/devpacks.store'
import { useSessionStore } from '../stores/session.store'
import { NAV_GROUPS, navOwner } from './nav'
import { useAccountMenu } from './use-account-menu'

const { t } = useI18n()
const route = useRoute()
const session = useSessionStore()
const menu = useAccountMenu()

// 子页面高亮所属的侧栏入口
const active = computed(() => navOwner(String(route.name ?? '')))
const account = computed(() => session.active)
const platformState = computed(() => account.value?.session.state ?? 'none')
const onAccountSelect = (key: string): void => void menu.select(key)
const badgeStore = useBadgesStore()
const devpacks = useDevPacksStore()
// 开发包的提示：未安装、本机有更新的版本、默认版本需处理（docs/architecture/devpacks.md §4）
const hints = computed<Record<string, string | null>>(() => ({ devpacks: devpacks.hint }))
// 网页端在对应子菜单上显示红点：作品活动有新活动、愿望单分析新开放
const dots = computed<Record<string, boolean>>(() => ({
  platformFeatures: badgeStore.badges.reviewActivity,
  analytics: badgeStore.badges.wishlistAnalysis
}))
onMounted(() => {
  badgeStore.start()
  void devpacks.refresh()
})
// 离开消息页时刷新未读数
watch(
  active,
  (now, before) => before === 'messages' && now !== 'messages' && void badgeStore.refresh()
)
</script>

<template>
  <nav class="nav">
    <NDropdown trigger="click" :options="menu.options.value" @select="onAccountSelect">
      <button type="button" class="nav__account">
        <NAvatar
          v-if="account?.avatarUrl"
          :size="32"
          :src="account.avatarUrl"
          object-fit="cover"
          class="nav__avatar"
        />
        <NAvatar v-else-if="account" :size="32" class="nav__avatar">{{
          account.name.slice(0, 1)
        }}</NAvatar>
        <span v-else class="nav__avatar"><UserRound :size="16" /></span>
        <span class="nav__account-main">
          <b>{{ account?.name ?? t('shell.signedOut') }}</b>
          <span v-if="platformState === 'expired'" class="is-warning">{{
            t('shell.relogin')
          }}</span>
          <span v-else-if="account" class="nav__status">
            <span v-if="account.developerLevel" class="nav__level">{{
              account.developerLevel
            }}</span>
            <SessionStateTag :session="account.session" size="tiny" />
          </span>
          <span v-else>{{ t('shell.signIn') }}</span>
        </span>
        <ChevronDown :size="14" />
      </button>
    </NDropdown>

    <RouterLink
      :to="{ name: 'messages' }"
      class="nav__item nav__item--message"
      :class="{ 'is-active': active === 'messages' }"
    >
      <Bell :size="16" />
      <span>{{ t('nav.messages') }}</span>
      <NBadge
        v-if="badgeStore.badges.unreadMail"
        class="nav__badge"
        :value="badgeStore.badges.unreadMail"
        :max="99"
      />
    </RouterLink>

    <template v-for="group in NAV_GROUPS" :key="group.label">
      <div class="nav__group">
        <span>{{ t(group.label) }}</span>
        <small v-if="group.web">{{ t('nav.webTag') }}</small>
      </div>
      <RouterLink
        v-for="item in group.items.filter((i) => !i.hidden)"
        :key="item.name"
        :to="{ name: item.name }"
        class="nav__item"
        :class="{ 'is-active': active === item.name }"
      >
        <component :is="item.icon" :size="16" />
        <span>{{ t(item.label) }}</span>
        <i v-if="dots[item.name]" class="nav__dot" />
        <em v-else-if="hints[item.name]" class="nav__hint" :class="`is-${hints[item.name]}`">{{
          t(`devpacks.hint.${hints[item.name]}`)
        }}</em>
      </RouterLink>
    </template>

    <div class="nav__foot">
      <RouterLink
        :to="{ name: 'settings' }"
        class="nav__item"
        :class="{ 'is-active': active === 'settings' }"
      >
        <Settings :size="16" />
        <span>{{ t('nav.settings') }}</span>
      </RouterLink>
    </div>
  </nav>
</template>

<style scoped>
.nav {
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 8px;
  overflow-y: auto;
  background: var(--nw-bg-base);
  border-right: 1px solid var(--nw-border);
}

.nav__account {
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
}

.nav__account:hover {
  background: var(--nw-bg-raised);
}

.nav__avatar {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  flex: none;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
}

.nav__account-main {
  flex: 1;
  min-width: 0;
  display: grid;
  line-height: 1.35;
}

.nav__account-main b {
  color: var(--nw-text);
}

.nav__account-main .n-tag {
  justify-self: start;
}

.nav__account-main > .nav__status {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  overflow: visible;
}

.nav__level {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--nw-text-2);
}

.nav__account-main span.is-warning {
  color: var(--nw-warning);
}

.nav__account-main > span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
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
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    color var(--nw-dur) var(--nw-ease);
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

.nav__item.is-active::before {
  transform: scaleY(1);
}

.nav__item svg {
  transition:
    color var(--nw-dur) var(--nw-ease),
    transform var(--nw-dur-fast) var(--nw-ease);
}

.nav__item:hover svg {
  transform: translateX(1px);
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
  gap: 6px;
}
</style>
