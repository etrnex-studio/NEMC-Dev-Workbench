<script setup lang="ts">
/** GitHub：设备码登录（界面只显示用户码，令牌留在主进程）、账号与已授予的权限。 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NAvatar, NButton, NCard } from 'naive-ui'
import { useGithub } from '../composables/use-vcs'
import { vcsApi } from '../vcs-api'
import AsyncReveal from '../../../components/base/AsyncReveal.vue'
import CardTitle from '../../../components/base/CardTitle.vue'
import StatusDot from '../../../components/base/StatusDot.vue'

const REVOKE_URL = 'https://github.com/settings/applications'

const { t } = useI18n()
const github = useGithub()
const s = computed(() => github.status.value)
const code = computed(() => github.pending.value)
const copied = ref(false)
const expiresAt = computed(() =>
  code.value
    ? new Date(code.value.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : ''
)

let copyTimer: ReturnType<typeof setTimeout> | null = null

async function copy(): Promise<void> {
  if (!code.value) return
  await navigator.clipboard.writeText(code.value.userCode)
  copied.value = true
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copied.value = false
    copyTimer = null
  }, 1500)
}

onMounted(github.load)
onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('settings.github.title')" :help="t('settings.github.help')" />
    </template>
    <template v-if="s?.account" #header-extra>
      <span class="state-plain">
        <StatusDot tone="success" />
        {{ t('settings.github.loggedIn') }}
      </span>
    </template>
    <AsyncReveal :ready="s !== null">
      <div v-if="s" class="body">
        <NAlert v-if="!s.configured" type="info" :show-icon="false">
          {{ t('settings.github.notConfigured') }}
        </NAlert>
        <template v-else>
          <NAlert v-if="s.expired" type="warning" :show-icon="false">
            {{ t('settings.github.expired') }}
          </NAlert>
          <NAlert v-if="s.unreachable" type="warning" :show-icon="false">
            {{ t('settings.github.unreachable') }}
          </NAlert>
          <NAlert v-if="!s.persistent" type="warning" :show-icon="false">
            {{ t('settings.github.notPersistent') }}
          </NAlert>

          <div v-if="code" class="code">
            <span class="code__title">{{ t('settings.github.codeTitle') }}</span>
            <span class="code__value">{{ code.userCode }}</span>
            <span class="code__hint">
              {{ t('settings.github.codeHint', { url: code.verificationUri }) }}
              {{ t('settings.github.expiresAt', { time: expiresAt }) }}
            </span>
            <div class="actions">
              <NButton size="small" type="primary" @click="copy">
                {{ copied ? t('settings.github.copied') : t('settings.github.copy') }}
              </NButton>
              <NButton size="small" @click="vcsApi.openExternal(code.verificationUri)">
                {{ t('settings.github.reopen') }}
              </NButton>
              <NButton size="small" quaternary @click="github.cancel">
                {{ t('settings.github.cancel') }}
              </NButton>
            </div>
          </div>

          <div v-else-if="s.account" class="account">
            <NAvatar v-if="s.account.avatarUrl" :src="s.account.avatarUrl" :size="40" round />
            <div class="account__main">
              <span class="account__name">{{ s.account.name || s.account.login }}</span>
              <span class="account__login">{{ `@${s.account.login}` }}</span>
            </div>
          </div>
          <div v-if="s.account && !code" class="scopes">
            <span class="scopes__label">{{ t('settings.github.scopes') }}</span>
            <span class="scopes__list">{{ s.account.scopes.join(' · ') }}</span>
          </div>

          <div v-if="!code" class="actions">
            <NButton
              v-if="!s.account"
              type="primary"
              size="small"
              :loading="github.busy.value"
              @click="github.login"
            >
              {{ t('settings.github.login') }}
            </NButton>
            <template v-else>
              <NButton size="small" @click="github.logout">{{
                t('settings.github.logout')
              }}</NButton>
              <NButton size="small" quaternary @click="vcsApi.openExternal(REVOKE_URL)">
                {{ t('settings.github.revoke') }}
              </NButton>
            </template>
          </div>
        </template>
      </div>
    </AsyncReveal>
  </NCard>
</template>

<style scoped>
.state-plain {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.body {
  display: grid;
  gap: var(--nw-sp-3);
}

.code {
  display: grid;
  justify-items: start;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3) var(--nw-sp-4);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-sunken);
}

.code__title,
.code__hint {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.code__value {
  font-family: var(--nw-mono);
  font-size: 28px;
  font-weight: 600;
  letter-spacing: 0.12em;
  color: var(--nw-text);
}

.account {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-3);
}

.account__main {
  display: grid;
}

.account__name {
  font-weight: 600;
}

.account__login,
.scopes__label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.scopes {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
}

.scopes__list {
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-2);
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2);
}
</style>
