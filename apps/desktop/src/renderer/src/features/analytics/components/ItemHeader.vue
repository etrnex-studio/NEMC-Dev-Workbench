<script setup lang="ts">
/** 单组件数据的组件卡：图标、名称、ID、评分，右侧为资源类型与状态（来自跳转参数）。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCard } from 'naive-ui'
import { Box, Star } from 'lucide-vue-next'

const props = defineProps<{
  id: string
  name: string
  icon: string
  type: string
  status: string
  rating: number | null
}>()
const { t } = useI18n()

const HOSTS = ['.163.com', '.127.net', '.126.net', '.netease.com']

/** 只显示平台 CDN 的 https 图片与演示用的 data:image（与主进程的过滤规则一致）。 */
const iconUrl = computed(() => {
  if (props.icon.startsWith('data:image/')) return props.icon
  try {
    const url = new URL(props.icon)
    return url.protocol === 'https:' && HOSTS.some((h) => url.hostname.endsWith(h))
      ? props.icon
      : ''
  } catch {
    return ''
  }
})
const unknown = (v: string): string => v || t('analytics.item.unknown')
</script>

<template>
  <NCard size="small">
    <div class="head">
      <div class="head__icon">
        <img v-if="iconUrl" :src="iconUrl" alt="" />
        <Box v-else :size="28" />
      </div>
      <div class="head__main">
        <div class="head__name">{{ name || id }}</div>
        <div class="head__meta">
          <span>{{ t('analytics.item.id', { id }) }}</span>
          <span class="head__rating">
            {{ t('analytics.item.rating') }}<Star :size="14" />{{
              rating ?? t('analytics.item.unknown')
            }}
          </span>
        </div>
      </div>
      <dl class="head__facts">
        <div>
          <dt>{{ t('analytics.item.type') }}</dt>
          <dd>{{ unknown(type) }}</dd>
        </div>
        <div>
          <dt>{{ t('analytics.item.status') }}</dt>
          <dd>{{ unknown(status) }}</dd>
        </div>
      </dl>
    </div>
  </NCard>
</template>

<style scoped>
.head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-4);
}

.head__icon {
  display: grid;
  place-items: center;
  flex: none;
  width: 64px;
  height: 64px;
  overflow: hidden;
  border-radius: var(--nw-radius-lg);
  background: var(--nw-bg-strong);
  color: var(--nw-text-3);
}

.head__icon img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  animation: nw-rise var(--nw-dur-slow) var(--nw-ease-out) both;
}

.head__main {
  flex: 1;
  min-width: 0;
  display: grid;
  gap: var(--nw-sp-1);
}

.head__name {
  font-size: var(--nw-fs-lg);
  font-weight: 600;
}

.head__meta {
  display: flex;
  gap: var(--nw-sp-4);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.head__rating {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.head__rating svg {
  color: var(--nw-warning);
}

.head__facts {
  display: flex;
  gap: var(--nw-sp-5);
  margin: 0;
}

.head__facts dt {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.head__facts dd {
  margin: 2px 0 0;
}
</style>
