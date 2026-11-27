<script setup lang="ts">
/**
 * 提审确认：“您确定要提审 名称 吗？”，可直接提审，或展开补充说明（≤500 字）后提审。
 * 冲突检测设置由调用方通过插槽提供（只有 AddOn 且账号允许时出现）。只收集输入，提交由调用方完成。
 */
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput } from 'naive-ui'
import AppDialog from '../../../components/base/AppDialog.vue'

const props = defineProps<{ name: string | null; busy?: boolean }>()
const emit = defineEmits<{ close: []; confirm: [text: string] }>()
defineSlots<{ default?(): unknown }>()
const { t } = useI18n()
const explaining = ref(false)
const text = ref('')

watch(
  () => props.name,
  () => {
    explaining.value = false
    text.value = ''
  }
)
</script>

<template>
  <AppDialog
    :show="name !== null"
    :title="t('listingShell.review.title')"
    size="sm"
    @close="emit('close')"
  >
    <div class="review">
      <p>
        {{ t('listingShell.review.confirmBefore') }}<b>{{ name }}</b
        >{{ t('listingShell.review.confirmAfter') }}
      </p>
      <slot />
      <Transition name="nw-fade">
        <div v-if="explaining" class="review__text">
          <NInput
            v-model:value="text"
            type="textarea"
            :maxlength="500"
            show-count
            :autosize="{ minRows: 3, maxRows: 6 }"
          />
          <small>{{ t('listingShell.review.textHint') }}</small>
        </div>
      </Transition>
    </div>
    <template #action>
      <div class="actions">
        <NButton v-if="!explaining" :disabled="busy" @click="explaining = true">{{
          t('listingShell.review.explain')
        }}</NButton>
        <NButton
          type="primary"
          :loading="busy"
          @click="emit('confirm', explaining ? text.trim() : '')"
          >{{
            t(explaining ? 'listingShell.review.submitWithText' : 'listingShell.review.submit')
          }}</NButton
        >
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.review {
  display: grid;
  gap: var(--nw-sp-3);
}

.review p {
  margin: 0;
}

.review__text {
  display: grid;
  gap: var(--nw-sp-1);
}

.review__text small {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
