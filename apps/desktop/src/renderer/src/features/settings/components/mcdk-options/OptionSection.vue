<script setup lang="ts">
/** MCDK 设置的折叠分组：使用原生 Transition 与 v-if，保证展开期间内部表单控件随状态实时更新。 */
import { ref } from 'vue'
import { ChevronRight } from 'lucide-vue-next'
import { collapseTransition } from '../../../../lib/collapse-transition'

const props = defineProps<{ title: string; defaultOpen?: boolean }>()
const open = ref(props.defaultOpen ?? false)
</script>

<template>
  <section class="section">
    <button type="button" class="section__head" :aria-expanded="open" @click="open = !open">
      <ChevronRight :size="15" class="section__chevron" :class="{ 'is-open': open }" />
      <span class="section__title">{{ title }}</span>
    </button>
    <Transition name="nw-collapse" v-bind="collapseTransition">
      <div v-if="open" class="section__body">
        <slot />
      </div>
    </Transition>
  </section>
</template>

<style scoped>
.section + .section {
  border-top: 1px solid var(--nw-border);
}

.section__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  width: 100%;
  padding: var(--nw-sp-3) 0;
  border: 0;
  background: transparent;
  color: var(--nw-text);
  font: inherit;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
}

.section__chevron {
  flex: none;
  color: var(--nw-text-3);
  transition: transform var(--nw-dur) var(--nw-ease);
}

.section__chevron.is-open {
  transform: rotate(90deg);
}

.section__body {
  padding: 0 0 var(--nw-sp-3) calc(15px + var(--nw-sp-2));
}
</style>
