<script setup lang="ts">
/**
 * 列表与详情侧栏：打开时先让出侧栏位置，侧栏从右侧滑入；关闭时侧栏先滑出，再收回位置
 * （否则离场中的侧栏会掉到列表下面）。切换到另一行时只让侧栏内容淡入。
 */
import { ref, watch } from 'vue'

const props = defineProps<{
  open: boolean
  /** 侧栏内容的标识（选中的行）；变化时内容淡入。 */
  contentKey: string | null
}>()
const reserved = ref(props.open)
watch(
  () => props.open,
  (open) => {
    if (open) reserved.value = true
  }
)
</script>

<template>
  <div class="split" :class="{ 'has-side': reserved }">
    <slot />
    <Transition name="nw-side" @after-leave="reserved = props.open">
      <div v-if="open" class="split__side">
        <div :key="contentKey ?? ''" class="split__content">
          <slot name="side" />
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--nw-sp-3);
}

.split.has-side {
  grid-template-columns: minmax(0, 1fr) 380px;
}

.split__side {
  position: sticky;
  top: 0;
}

.split__content {
  animation: split-content var(--nw-dur) var(--nw-ease-out) both;
}

@keyframes split-content {
  from {
    opacity: 0;
  }
}
</style>
