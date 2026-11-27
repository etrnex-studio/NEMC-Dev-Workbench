<script setup lang="ts">
/** 维护公告：有需要维护的作品时弹出，只能点“确定”关闭（components.md §4.5）。 */
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import type { MaintainItem } from '../../../../../../shared/dto/listing'
import AppDialog from '../../../../components/base/AppDialog.vue'

defineProps<{ items: readonly MaintainItem[] | null }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
</script>

<template>
  <AppDialog
    :show="items !== null && items.length > 0"
    :title="t('listing.dialogs.maintain.title')"
    size="xl"
    :mask-closable="false"
    :closable="false"
    @close="emit('close')"
  >
    <div class="maintain">
      <p>{{ t('listing.dialogs.maintain.intro') }}</p>
      <ul>
        <li v-for="(item, i) in items ?? []" :key="item.id" class="nw-rise" :style="{ '--i': i }">
          {{
            t('listing.dialogs.maintain.item', {
              id: item.id,
              name: item.name,
              time: item.updatedAt
            })
          }}
        </li>
      </ul>
      <p>{{ t('listing.dialogs.maintain.outro') }}</p>
    </div>
    <template #action>
      <div class="actions">
        <NButton type="primary" @click="emit('close')">{{
          t('listing.dialogs.maintain.ok')
        }}</NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.maintain p {
  margin: 0;
}

.maintain ul {
  margin: var(--nw-sp-2) 0;
  padding-left: var(--nw-sp-5);
  display: grid;
  gap: var(--nw-sp-1);
}

.actions {
  display: flex;
  justify-content: flex-end;
}
</style>
