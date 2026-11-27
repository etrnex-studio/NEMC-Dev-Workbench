<script setup lang="ts">
/** 公告栏：按平台配置的间隔轮换公告，有链接的公告点击后用系统浏览器打开。 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { ChevronsRight, Megaphone } from 'lucide-vue-next'
import type { IncentiveNoticeView } from '../../../../../shared/dto/incentive'

const props = defineProps<{ notices: readonly IncentiveNoticeView[]; intervalSec: number }>()
const emit = defineEmits<{ open: [url: string] }>()
const index = ref(0)
const current = computed(() => props.notices[index.value] ?? null)
let timer: ReturnType<typeof setInterval> | undefined

function restart(): void {
  clearInterval(timer)
  index.value = 0
  // 网页端间隔为 0 时不轮换
  if (props.notices.length > 1 && props.intervalSec > 0) {
    timer = setInterval(() => {
      index.value = (index.value + 1) % props.notices.length
    }, props.intervalSec * 1000)
  }
}

watch(() => [props.notices, props.intervalSec], restart, { immediate: true })
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div v-if="current" class="notice">
    <Megaphone :size="16" class="notice__icon" />
    <Transition name="nw-fade" mode="out-in">
      <button
        :key="index"
        type="button"
        class="notice__text"
        :class="{ 'is-link': current.url }"
        :disabled="!current.url"
        @click="current.url && emit('open', current.url)"
      >
        <span>{{ current.text }}</span>
        <ChevronsRight v-if="current.url" :size="14" />
      </button>
    </Transition>
  </div>
</template>

<style scoped>
.notice {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-height: 36px;
  padding: 0 var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-raised);
}

.notice__icon {
  flex: none;
  color: var(--nw-warning);
}

.notice__text {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-1);
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
  text-align: left;
}

.notice__text span {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.notice__text.is-link {
  cursor: pointer;
  transition: color var(--nw-dur) var(--nw-ease);
}

.notice__text.is-link:hover {
  color: var(--nw-text);
}
</style>
