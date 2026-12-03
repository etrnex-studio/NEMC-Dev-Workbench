<script setup lang="ts">
/**
 * 统一的卡片弹窗：宽度分档，高度不超过窗口（避开标题栏的拖动区），
 * 标题与底部按钮固定，只有内容区滚动。可选支持放大全屏预览。所有表单与详情弹窗都用它。
 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Maximize2, Minimize2 } from 'lucide-vue-next'
import { NButton, NModal, NTooltip } from 'naive-ui'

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
    /** 允许放大至当前窗口可用区域（适用于设计稿与画布对比预览）。 */
    maximizable?: boolean
  }>(),
  {
    title: '',
    size: 'md',
    maskClosable: true,
    closable: true,
    autoFocus: true,
    maximizable: false
  }
)
const emit = defineEmits<{ close: []; maximizedChange: [value: boolean] }>()
defineSlots<{ default(): unknown; action?(): unknown; 'header-extra'?(): unknown }>()

const { t } = useI18n()
const WIDTH: Readonly<Record<DialogSize, number>> = { sm: 440, md: 600, lg: 760, xl: 900 }
const maximized = ref(false)

watch(
  () => props.show,
  (visible) => {
    if (!visible && maximized.value) {
      maximized.value = false
      emit('maximizedChange', false)
    }
  }
)

function toggleMaximized(): void {
  maximized.value = !maximized.value
  emit('maximizedChange', maximized.value)
}

const modalStyle = computed(() =>
  maximized.value
    ? { width: 'calc(100vw - 32px)' }
    : { width: `min(${WIDTH[props.size]}px, calc(100vw - 48px))` }
)
</script>

<template>
  <NModal
    :show="props.show"
    preset="card"
    :title="props.title"
    class="nw-dialog"
    :class="{ 'nw-dialog--maximized': maximized }"
    :style="modalStyle"
    :bordered="false"
    :closable="props.closable"
    :mask-closable="props.maskClosable"
    :auto-focus="props.autoFocus"
    @update:show="(v: boolean) => !v && emit('close')"
  >
    <template v-if="$slots['header-extra'] || props.maximizable" #header-extra>
      <div class="nw-dialog__header-extra">
        <slot name="header-extra" />
        <NTooltip v-if="props.maximizable" placement="bottom">
          <template #trigger>
            <NButton
              size="tiny"
              quaternary
              :aria-label="t(maximized ? 'common.restore' : 'common.maximize')"
              @click="toggleMaximized"
            >
              <template #icon>
                <Minimize2 v-if="maximized" :size="14" />
                <Maximize2 v-else :size="14" />
              </template>
            </NButton>
          </template>
          {{ t(maximized ? 'common.restore' : 'common.maximize') }}
        </NTooltip>
      </div>
    </template>
    <slot />
    <template v-if="$slots.action" #action><slot name="action" /></template>
  </NModal>
</template>

<style scoped>
.nw-dialog__header-extra {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
</style>
