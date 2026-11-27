<script setup lang="ts">
/** 提审弹窗中的冲突检测（AddOn 且账号允许）：接收范围与检测范围，“全部”与具体项互斥。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSelect } from 'naive-ui'

defineProps<{ notify: number; scopes: number[] }>()
const emit = defineEmits<{ 'update:notify': [value: number]; 'update:scopes': [value: number[]] }>()
const { t, tm, rt } = useI18n()

const notifyOptions = computed(() =>
  [0, 1, 2].map((value) => ({ value, label: t(`editor.review.notify.n${value}`) }))
)
// 检测范围 0 为“全部”，1–41 为各类资源（文案照网页端）
const scopeOptions = computed(() => {
  const raw = tm('editor.review.scopes')
  return Array.isArray(raw) ? raw.map((label, value) => ({ value, label: rt(label) })) : []
})
</script>

<template>
  <div class="conflict">
    <label>{{ t('editor.review.conflict') }}</label>
    <NSelect
      :value="notify"
      :options="notifyOptions"
      size="small"
      @update:value="(v: number) => emit('update:notify', v)"
    />
    <template v-if="notify !== 0">
      <label>{{ t('editor.review.scope') }}</label>
      <NSelect
        :value="scopes"
        :options="scopeOptions"
        multiple
        filterable
        size="small"
        max-tag-count="responsive"
        @update:value="(v: number[]) => emit('update:scopes', v)"
      />
    </template>
  </div>
</template>

<style scoped>
.conflict {
  display: grid;
  grid-template-columns: 80px minmax(0, 1fr);
  align-items: center;
  gap: var(--nw-sp-2);
}

.conflict label {
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}
</style>
