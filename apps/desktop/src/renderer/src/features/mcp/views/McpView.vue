<script setup lang="ts">
/** Agent 工具页：MCP 本地服务、Agent 与 CLI 接入、最近调用、工具与权限；改端口或令牌后刷新配置状态。 */
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import PageHeader from '../../../components/base/PageHeader.vue'
import PageLayout from '../../../layouts/PageLayout.vue'
import McpAgentsCard from '../components/McpAgentsCard.vue'
import McpCallsCard from '../components/McpCallsCard.vue'
import McpServerCard from '../components/McpServerCard.vue'
import McpToolsCard from '../components/McpToolsCard.vue'
import { useMcpServer } from '../composables/use-mcp'

const { t } = useI18n()
const server = useMcpServer()
const revision = ref(0)
</script>

<template>
  <PageLayout>
    <PageHeader :title="t('nav.mcp')" :crumbs="[t('nav.groups.tools'), t('nav.mcp')]" />
    <div class="page">
      <McpServerCard :server="server" @config-changed="revision += 1" />
      <McpAgentsCard :revision="revision" />
      <McpCallsCard :calls="server.overview.value?.calls ?? null" />
      <McpToolsCard
        :unrestricted="server.overview.value?.unrestricted ?? false"
        :exposure-mode="server.overview.value?.exposureMode ?? 'compact'"
        :busy="server.busy.value"
        @toggle-unrestricted="(v) => void server.setUnrestricted(v)"
        @switch-compact="() => void server.setExposureMode('compact')"
      />
    </div>
  </PageLayout>
</template>

<style scoped>
.page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--nw-sp-4);
}
</style>
