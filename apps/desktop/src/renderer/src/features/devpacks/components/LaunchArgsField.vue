<script setup lang="ts">
/** 启动参数：额外参数原样附加在启动命令后；工作台自己不附带账号与统计参数。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput } from 'naive-ui'

const props = defineProps<{ value: string; busy: boolean }>()
const emit = defineEmits<{ save: [args: string] }>()
const { t } = useI18n()
const draft = ref(props.value)

watch(
  () => props.value,
  (value) => (draft.value = value)
)
const changed = computed(() => draft.value.trim() !== props.value.trim())
</script>

<template>
  <div class="args">
    <div class="args__row">
      <NInput
        v-model:value="draft"
        class="args__input"
        size="small"
        clearable
        :maxlength="2000"
        :placeholder="t('devpacks.launchArgs.placeholder')"
        @keyup.enter="changed && emit('save', draft)"
      />
      <NButton size="small" :disabled="!changed" :loading="busy" @click="emit('save', draft)">
        {{ t('devpacks.launchArgs.save') }}
      </NButton>
    </div>
  </div>
</template>

<style scoped>
.args {
  flex: 1;
  min-width: 0;
}

.args__row {
  display: flex;
  gap: var(--nw-sp-2);
}

.args__input {
  flex: 1;
  min-width: 0;
}

.args__input :deep(input) {
  font-family: var(--nw-mono);
}
</style>
