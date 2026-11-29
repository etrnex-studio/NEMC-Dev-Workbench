<script setup lang="ts">
import { NInput } from 'naive-ui'
import { Search } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'
import logoUrl from '../assets/logo-small.svg'

const emit = defineEmits<{ openPalette: [] }>()
const { t } = useI18n()
</script>

<template>
  <header class="titlebar">
    <!-- 原生窗口控制按钮覆盖在右侧；内容区宽度取 Window Controls Overlay 提供的可用区域。 -->
    <div class="titlebar__inner">
      <div class="titlebar__brand">
        <img :src="logoUrl" alt="" />
        <span>{{ t('app.name') }}</span>
      </div>
      <div class="titlebar__search" @click="emit('openPalette')">
        <NInput size="small" readonly :placeholder="t('shell.search')">
          <template #prefix><Search :size="14" /></template>
          <template #suffix
            ><kbd class="titlebar__kbd">{{ t('shell.searchShortcut') }}</kbd></template
          >
        </NInput>
      </div>
    </div>
  </header>
</template>

<style scoped>
.titlebar {
  height: var(--nw-titlebar-h);
  background: var(--nw-bg-base);
  border-bottom: 1px solid var(--nw-border);
  user-select: none;
  -webkit-app-region: drag;
}

.titlebar__inner {
  width: env(titlebar-area-width, 100%);
  height: 100%;
  display: grid;
  /* 品牌列宽保持不小于 200px，侧栏收起时左上角标题不被挤压 */
  grid-template-columns: minmax(200px, var(--nw-sider-w)) 1fr minmax(200px, var(--nw-sider-w));
  align-items: center;
}

.titlebar__brand {
  display: flex;
  align-items: center;
  gap: 9px;
  padding-left: 16px;
  font-weight: 600;
}

.titlebar__brand img {
  width: 20px;
  height: 20px;
}

.titlebar__search {
  justify-self: center;
  width: min(480px, 100%);
  cursor: pointer;
  -webkit-app-region: no-drag;
}

.titlebar__search :deep(.n-input__input-el) {
  cursor: pointer;
}

.titlebar__kbd {
  padding: 1px 5px;
  border: 1px solid var(--nw-border-strong);
  border-radius: var(--nw-radius-sm);
  color: var(--nw-text-2);
  font: var(--nw-fs-xs) var(--nw-mono);
}
</style>
