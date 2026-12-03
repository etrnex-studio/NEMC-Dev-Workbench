<script setup lang="ts">
/** 复用呼吸状态圆点：用于 MCP 服务状态、本机 CLI 就绪与 ACP 连接实时指示。 */
export type StatusDotTone = 'success' | 'info' | 'warning' | 'error' | 'muted'

withDefaults(
  defineProps<{
    readonly tone?: StatusDotTone
    readonly pulse?: boolean
    readonly size?: number
  }>(),
  {
    tone: 'muted',
    pulse: false,
    size: 7
  }
)
</script>

<template>
  <span
    class="nw-dot"
    :class="[`is-${tone}`, { 'is-pulse': pulse }]"
    :style="{ width: `${size}px`, height: `${size}px` }"
    aria-hidden="true"
  />
</template>

<style scoped>
.nw-dot {
  position: relative;
  display: inline-block;
  flex: none;
  border-radius: 50%;
  background: var(--nw-text-3);
  transition:
    background-color var(--nw-dur) var(--nw-ease),
    box-shadow var(--nw-dur) var(--nw-ease);
}

.nw-dot.is-success {
  background: var(--nw-success);
  box-shadow: 0 0 0 3px var(--nw-success-soft);
}

.nw-dot.is-info {
  background: var(--nw-info);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--nw-info) 22%, transparent);
}

.nw-dot.is-warning {
  background: var(--nw-warning);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--nw-warning) 22%, transparent);
}

.nw-dot.is-error {
  background: var(--nw-error);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--nw-error) 22%, transparent);
}

.nw-dot.is-pulse::after {
  content: '';
  position: absolute;
  inset: -3px;
  border-radius: 50%;
  background: currentColor;
  opacity: 0;
  animation: nw-dot-breathe 2.2s var(--nw-ease) infinite;
}

.nw-dot.is-success.is-pulse::after {
  color: var(--nw-success);
}

.nw-dot.is-info.is-pulse::after {
  color: var(--nw-info);
  animation-duration: 1.3s;
}

.nw-dot.is-warning.is-pulse::after {
  color: var(--nw-warning);
}

.nw-dot.is-error.is-pulse::after {
  color: var(--nw-error);
}

@keyframes nw-dot-breathe {
  0% {
    opacity: 0.45;
    transform: scale(0.85);
  }
  70% {
    opacity: 0;
    transform: scale(1.9);
  }
  100% {
    opacity: 0;
    transform: scale(1.9);
  }
}
</style>
