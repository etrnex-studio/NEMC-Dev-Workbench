<script setup lang="ts">
/** 节点树单行悬停快捷操作组：切换显隐、复制与删除。 */
import { useI18n } from 'vue-i18n'
import { Copy, Eye, EyeOff, Trash2 } from 'lucide-vue-next'
import { NTooltip } from 'naive-ui'

defineProps<{
  readonly visible: boolean
  readonly isScreen: boolean
}>()

const emit = defineEmits<{
  toggleVisible: []
  duplicate: []
  delete: []
}>()

const { t } = useI18n()
</script>

<template>
  <div class="ops" @click.stop>
    <NTooltip placement="top">
      <template #trigger>
        <button
          type="button"
          class="ops__btn"
          :aria-label="t('studioEditor.tree.toggleVisible')"
          @click="emit('toggleVisible')"
        >
          <Eye v-if="visible" :size="12" />
          <EyeOff v-else :size="12" />
        </button>
      </template>
      {{ t('studioEditor.tree.toggleVisible') }}
    </NTooltip>

    <NTooltip v-if="!isScreen" placement="top">
      <template #trigger>
        <button
          type="button"
          class="ops__btn"
          :aria-label="t('studioEditor.tree.duplicate')"
          @click="emit('duplicate')"
        >
          <Copy :size="12" />
        </button>
      </template>
      {{ t('studioEditor.tree.duplicate') }}
    </NTooltip>

    <NTooltip placement="top">
      <template #trigger>
        <button
          type="button"
          class="ops__btn"
          :aria-label="t('studioEditor.tree.delete')"
          @click="emit('delete')"
        >
          <Trash2 :size="12" />
        </button>
      </template>
      {{ t('studioEditor.tree.delete') }}
    </NTooltip>
  </div>
</template>

<style scoped>
.ops {
  display: flex;
  align-items: center;
  gap: 1px;
}

.ops__btn {
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--nw-radius-sm);
  background: transparent;
  color: var(--nw-text-3);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.ops__btn:hover {
  background: var(--nw-bg-strong);
  color: var(--nw-text);
}
</style>
