<script setup lang="ts">
/** 链接：输入地址后加到选中的文字上；只允许平台认可的域名。 */
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NPopover } from 'naive-ui'
import { Link2 } from 'lucide-vue-next'
import { richLinkAllowed } from '../../../../../shared/rich-link'

const props = defineProps<{ value: string | null }>()
const emit = defineEmits<{ apply: [href: string | null] }>()
const { t } = useI18n()
const open = ref(false)
const href = ref('')
const invalid = computed(() => href.value.trim() !== '' && !richLinkAllowed(href.value.trim()))

watch(open, (shown) => {
  if (shown) href.value = props.value ?? ''
})

function apply(value: string | null): void {
  if (value !== null && (!value.trim() || invalid.value)) return
  open.value = false
  emit('apply', value === null ? null : value.trim())
}
</script>

<template>
  <NPopover v-model:show="open" trigger="click" placement="bottom-start" :show-arrow="false">
    <template #trigger>
      <NButton
        size="tiny"
        :quaternary="!value"
        :secondary="Boolean(value)"
        :type="value ? 'primary' : 'default'"
        :aria-label="t('rich.link')"
        @mousedown.prevent
      >
        <template #icon><Link2 :size="14" /></template>
      </NButton>
    </template>
    <div class="link">
      <NInput
        v-model:value="href"
        size="small"
        :status="invalid ? 'error' : undefined"
        :placeholder="t('rich.linkPlaceholder')"
        @keydown.enter.prevent="apply(href)"
      />
      <span class="link__hint" :class="{ 'is-error': invalid }">{{ t('rich.linkHosts') }}</span>
      <div class="link__actions">
        <NButton v-if="value" size="tiny" quaternary @click="apply(null)">
          {{ t('rich.linkRemove') }}
        </NButton>
        <NButton
          size="tiny"
          type="primary"
          :disabled="!href.trim() || invalid"
          @click="apply(href)"
        >
          {{ t('rich.linkApply') }}
        </NButton>
      </div>
    </div>
  </NPopover>
</template>

<style scoped>
.link {
  display: grid;
  gap: var(--nw-sp-2);
  width: 300px;
}

.link__hint {
  font-size: var(--nw-fs-xs);
  color: var(--nw-text-3);
}

.link__hint.is-error {
  color: var(--nw-error);
}

.link__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
