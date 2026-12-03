<script setup lang="ts">
/** 属性编辑器取色器封装：保持受控草稿态实时拖动，并在释放、确认或收起弹窗时提交颜色值。 */
import { ref, watch } from 'vue'
import { NColorPicker } from 'naive-ui'

const props = withDefaults(
  defineProps<{
    readonly value: string
    readonly showAlpha?: boolean
  }>(),
  { showAlpha: false }
)

const emit = defineEmits<{ commit: [value: string] }>()

const draft = ref(props.value)
const dirty = ref(false)
const open = ref(false)

watch(
  () => props.value,
  (next) => {
    if (!open.value || !dirty.value) {
      draft.value = next
      dirty.value = false
    }
  }
)

function commitValue(val: string): void {
  draft.value = val
  dirty.value = false
  if (val !== props.value) emit('commit', val)
}

function onUpdateValue(val: string): void {
  draft.value = val
  dirty.value = true
}

function onUpdateShow(shown: boolean): void {
  open.value = shown
  if (!shown && dirty.value) commitValue(draft.value)
}
</script>

<template>
  <NColorPicker
    size="small"
    :modes="['hex']"
    :actions="['confirm']"
    :show-alpha="showAlpha"
    :value="draft"
    @update:value="onUpdateValue"
    @complete="commitValue"
    @confirm="commitValue"
    @update:show="onUpdateShow"
  />
</template>
