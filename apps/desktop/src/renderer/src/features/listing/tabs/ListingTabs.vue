<script setup lang="ts">
/**
 * 上架与资源管理的三级标签（手机版）：上架管理、整合包、联机大厅商品、个性化皮肤。
 * 显示条件由调用方传入：整合包受运营开关控制，个性化皮肤只对官方账号显示（docs/internal/platform/features/pe-resources.md §0.1）。
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NTab, NTabs } from 'naive-ui'

const props = withDefaults(defineProps<{ combos?: boolean; persona?: boolean }>(), {
  combos: false,
  persona: false
})
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const tabs = computed(() => [
  { name: 'listing', label: t('listingShell.tabs.listing') },
  ...(props.combos ? [{ name: 'listingCombos', label: t('listingShell.tabs.combos') }] : []),
  { name: 'listingLobby', label: t('listingShell.tabs.lobby') },
  ...(props.persona ? [{ name: 'listingPersona', label: t('listingShell.tabs.persona') }] : [])
])
// 子页面（编辑、详情）归属到所在的标签
const current = computed(() => String(route.meta.listingTab ?? route.name ?? 'listing'))
</script>

<template>
  <NTabs
    :value="current"
    type="line"
    size="small"
    class="tabs"
    @update:value="(name: string) => router.push({ name })"
  >
    <NTab v-for="tab in tabs" :key="tab.name" :name="tab.name" :tab="tab.label" />
  </NTabs>
</template>

<style scoped>
.tabs {
  margin-bottom: var(--nw-sp-1);
}
</style>
