<script setup lang="ts">
/**
 * Agent 调用需要确认的工具时弹出：谁在调用、哪个工具与风险、以哪个开发者账号执行、参数原文、自动拒绝的倒计时。
 * 关闭弹窗即拒绝；倒计时用进度条显示剩余时间，每秒更新。
 */
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NProgress, NTag } from 'naive-ui'
import type { McpApprovalView, McpRisk } from '../../../../shared/dto/mcp'
import AppDialog from '../base/AppDialog.vue'

const props = defineProps<{ request: McpApprovalView | null; queued: number }>()
const emit = defineEmits<{ answer: [id: string, allow: boolean] }>()
const { t, te } = useI18n()

const RISK_TONES: Record<McpRisk, 'default' | 'info' | 'warning' | 'error'> = {
  read: 'default',
  local: 'info',
  write: 'warning',
  platform: 'error'
}

const now = ref(Date.now())
const timer = setInterval(() => (now.value = Date.now()), 1000)
onBeforeUnmount(() => clearInterval(timer))
watch(
  () => props.request?.id,
  () => (now.value = Date.now())
)

const r = computed(() => props.request)
const seconds = computed(() =>
  r.value ? Math.max(0, Math.ceil((r.value.expiresAt - now.value) / 1000)) : 0
)
const percent = computed(() => {
  const req = r.value
  if (!req) return 0
  return (Math.max(0, req.expiresAt - now.value) / (req.expiresAt - req.createdAt)) * 100
})
const label = (key: string) => (te(`mcp.args.${key}`) ? t(`mcp.args.${key}`) : key)
const toolTitle = (name: string) =>
  te(`mcp.toolNames.${name}.title`) ? t(`mcp.toolNames.${name}.title`) : name

function answer(allow: boolean): void {
  if (r.value) emit('answer', r.value.id, allow)
}
</script>

<template>
  <AppDialog
    :show="r !== null"
    :title="t('mcp.approval.title')"
    size="md"
    :mask-closable="false"
    @close="answer(false)"
  >
    <Transition name="nw-fade" mode="out-in">
      <div v-if="r" :key="r.id" class="approval">
        <p class="approval__lead">
          {{
            t('mcp.approval.lead', {
              client: r.client ?? t('mcp.approval.unknownClient'),
              tool: toolTitle(r.tool)
            })
          }}
        </p>
        <div class="approval__tool">
          <code>{{ r.tool }}</code>
          <NTag size="small" :bordered="false" :type="RISK_TONES[r.risk]">
            {{ t(`mcp.risks.${r.risk}`) }}
          </NTag>
        </div>
        <p v-if="r.account" class="hint">{{ t('mcp.approval.account', { name: r.account }) }}</p>
        <h4>{{ t('mcp.approval.args') }}</h4>
        <p v-if="!r.args.length" class="hint">{{ t('mcp.approval.noArgs') }}</p>
        <dl v-else class="args">
          <template v-for="a in r.args" :key="a.key">
            <dt>{{ label(a.key) }}</dt>
            <dd class="nw-selectable">{{ a.value }}</dd>
          </template>
        </dl>
        <div class="countdown">
          <NProgress
            type="line"
            status="warning"
            :percentage="percent"
            :height="3"
            :show-indicator="false"
          />
          <span class="hint">{{ t('mcp.approval.countdown', { seconds }) }}</span>
        </div>
        <p v-if="queued > 1" class="hint">{{ t('mcp.approval.queued', { n: queued - 1 }) }}</p>
      </div>
    </Transition>
    <template #action>
      <div class="actions">
        <NButton @click="answer(false)">{{ t('mcp.approval.deny') }}</NButton>
        <NButton :type="r?.risk === 'platform' ? 'warning' : 'primary'" @click="answer(true)">
          {{ t('mcp.approval.allow') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.approval {
  display: grid;
  gap: var(--nw-sp-3);
}

.approval__lead {
  margin: 0;
  font-size: var(--nw-fs-md);
}

.approval__tool {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.approval__tool code {
  font-family: var(--nw-mono);
  color: var(--nw-text-2);
}

h4 {
  margin: 0;
  font-size: var(--nw-fs-sm);
  font-weight: 600;
}

.args {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: var(--nw-sp-2) var(--nw-sp-3);
  max-height: 280px;
  margin: 0;
  padding: var(--nw-sp-3);
  overflow: auto;
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.args dt {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.args dd {
  margin: 0;
  font-family: var(--nw-mono);
  font-size: var(--nw-fs-sm);
  white-space: pre-wrap;
  word-break: break-all;
}

.countdown {
  display: grid;
  gap: var(--nw-sp-1);
}

.hint {
  margin: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
