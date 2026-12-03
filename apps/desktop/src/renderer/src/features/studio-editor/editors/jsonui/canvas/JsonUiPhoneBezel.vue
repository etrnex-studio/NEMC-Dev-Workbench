<script setup lang="ts">
/** 手机横屏圆角异形屏蒙层：按当前 GUI 标度对应的安全区缩进绘制挖孔、手势条与安全区虚线框。 */
import { computed } from 'vue'

const props = defineProps<{
  readonly zoom: number
  readonly safeInsetX: number
  readonly safeInsetBottom: number
}>()

const safeStyle = computed(() => ({
  left: `${Math.round(props.safeInsetX * props.zoom)}px`,
  right: `${Math.round(props.safeInsetX * props.zoom)}px`,
  top: '0px',
  bottom: `${Math.round(props.safeInsetBottom * props.zoom)}px`
}))

const cutoutStyle = computed(() => ({
  left: `${Math.max(5, Math.round(props.safeInsetX * 0.32 * props.zoom))}px`,
  width: `${Math.max(6, Math.round(props.safeInsetX * 0.36 * props.zoom))}px`,
  height: `${Math.max(28, Math.round(props.safeInsetX * 2.2 * props.zoom))}px`
}))

const homeBarStyle = computed(() => ({
  bottom: `${Math.max(3, Math.round(props.safeInsetBottom * 0.32 * props.zoom))}px`,
  width: `${Math.max(64, Math.round(props.safeInsetX * 4.2 * props.zoom))}px`,
  height: `${Math.max(3, Math.round(props.safeInsetBottom * 0.32 * props.zoom))}px`
}))
</script>

<template>
  <div class="phone-bezel" aria-hidden="true">
    <div class="phone-bezel__safe" :style="safeStyle" />
    <div class="phone-bezel__cutout" :style="cutoutStyle" />
    <div class="phone-bezel__home" :style="homeBarStyle" />
  </div>
</template>

<style scoped>
.phone-bezel {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 4;
}

.phone-bezel__safe {
  position: absolute;
  border: 1px dashed color-mix(in srgb, var(--nw-cyan) 55%, transparent);
  background: transparent;
}

.phone-bezel__cutout {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  border-radius: 999px;
  background: #090a0c;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08);
}

.phone-bezel__home {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.42);
}
</style>
