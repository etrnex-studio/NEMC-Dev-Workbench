<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { Copy, ExternalLink } from 'lucide-vue-next'
import OptionCard from '../../../components/base/OptionCard.vue'
import PageHeader from '../../../components/base/PageHeader.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import CookieLoginPanel from '../components/CookieLoginPanel.vue'
import OfficialLoginPanel from '../components/OfficialLoginPanel.vue'
import { useLogin } from '../composables/use-login'

const { t } = useI18n()
// 官方登录更方便，排在前面并默认选中；Cookie 粘贴作为备选
const method = ref<'cookie' | 'official'>('official')
const { demo } = useLogin()
</script>

<template>
  <PageLayout>
    <div class="login">
      <PageHeader :title="t('login.title')" :crumbs="[t('nav.groups.account'), t('login.title')]">
        <template #meta>
          <span>{{ t('login.meta.partition') }}</span>
          <span>{{ t('login.meta.local') }}</span>
        </template>
      </PageHeader>
      <div class="login__methods" role="radiogroup">
        <OptionCard
          :icon="ExternalLink"
          :title="t('login.methods.official.title')"
          :description="t('login.methods.official.desc')"
          :active="method === 'official'"
          @select="method = 'official'"
        />
        <OptionCard
          :icon="Copy"
          :title="t('login.methods.cookie.title')"
          :description="t('login.methods.cookie.desc')"
          :active="method === 'cookie'"
          @select="method = 'cookie'"
        />
      </div>
      <p class="login__demo">
        <span>{{ t('login.demo.hint') }}</span>
        <NButton text type="primary" @click="demo">{{ t('login.demo.action') }}</NButton>
      </p>
      <OfficialLoginPanel v-if="method === 'official'" />
      <CookieLoginPanel v-else />
    </div>
  </PageLayout>
</template>

<style scoped>
.login__demo {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.login {
  display: grid;
  gap: var(--nw-sp-4);
}

.login__methods {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--nw-sp-3);
}
</style>
