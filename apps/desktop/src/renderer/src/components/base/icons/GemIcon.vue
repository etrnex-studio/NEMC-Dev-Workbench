<script setup lang="ts">
/** 钻石：切面宝石的轮廓加淡色填充，线条规格与 lucide 一致（24 网格、2px 圆角线）。 */
withDefaults(defineProps<{ size?: number }>(), { size: 16 })
</script>

<template>
  <svg
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M7 3.5h10l4.5 5.5L12 20.5 2.5 9z" fill="currentColor" fill-opacity="0.18" />
    <path d="M2.5 9h19" />
    <path d="M9.5 9 12 20.5 14.5 9" />
    <path d="m7 3.5 2.5 5.5L12 3.5l2.5 5.5L17 3.5" stroke-width="1.5" />
  </svg>
</template>
