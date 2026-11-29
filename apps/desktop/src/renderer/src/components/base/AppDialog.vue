<script setup lang="ts">
/**
 * 统一的卡片弹窗：宽度分档，高度不超过窗口（避开标题栏的拖动区），
 * 标题与底部按钮固定，只有内容区滚动。所有表单与详情弹窗都用它。
 */
import { NModal } from 'naive-ui'

type DialogSize = 'sm' | 'md' | 'lg' | 'xl'

const props = withDefaults(
  defineProps<{
    show: boolean
    title?: string
    size?: DialogSize
    /** 表单类弹窗传 false，避免点到遮罩时丢失输入。 */
    maskClosable?: boolean
    closable?: boolean
    /** 打开时是否自动聚焦第一个可聚焦元素；纯阅读类弹窗传 false 避免误聚焦正文中的链接。 */
    autoFocus?: boolean
  }>(),
  { title: '', size: 'md', maskClosable: true, closable: true, autoFocus: true }
)
const emit = defineEmits<{ close: [] }>()
defineSlots<{ default(): unknown; action?(): unknown; 'header-extra'?(): unknown }>()

const WIDTH: Readonly<Record<DialogSize, number>> = { sm: 440, md: 600, lg: 760, xl: 900 }
</script>

<template>
  <NModal
    :show="props.show"
    preset="card"
    :title="props.title"
    class="nw-dialog"
    :style="{ width: `min(${WIDTH[props.size]}px, calc(100vw - 48px))` }"
    :bordered="false"
    :closable="props.closable"
    :mask-closable="props.maskClosable"
    :auto-focus="props.autoFocus"
    @update:show="(v: boolean) => !v && emit('close')"
  >
    <template v-if="$slots['header-extra']" #header-extra><slot name="header-extra" /></template>
    <slot />
    <template v-if="$slots.action" #action><slot name="action" /></template>
  </NModal>
</template>
