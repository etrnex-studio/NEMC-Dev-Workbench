<script setup lang="ts">
/** 提审弹窗中的冲突检测（仅 AddOn 且账号允许）：接收范围与检测范围，“全部”与具体项互斥。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NFormItem, NSelect } from 'naive-ui'

const mode = defineModel<0 | 1 | 2>('mode', { required: true })
const scopes = defineModel<number[]>('scopes', { required: true })
const { t, tm } = useI18n()

const modeOptions = computed(() => [
  { value: 0, label: t('listing.dialogs.conflict.none') },
  { value: 1, label: t('listing.dialogs.conflict.own') },
  { value: 2, label: t('listing.dialogs.conflict.all') }
])
const scopeOptions = computed(() =>
  (tm('listing.dialogs.conflict.scopes') as unknown[]).map((_, value) => ({
    value,
    label: t(`listing.dialogs.conflict.scopes.${value}`)
  }))
)

function onScopes(next: number[]): void {
  const added = next.find((v) => !scopes.value.includes(v))
  scopes.value = added === 0 ? [0] : next.filter((v) => v !== 0)
}
</script>

<template>
  <div class="conflict">
    <NFormItem
      :label="t('listing.dialogs.conflict.label')"
      label-placement="left"
      :show-feedback="false"
    >
      <NSelect v-model:value="mode" :options="modeOptions" />
    </NFormItem>
    <Transition name="nw-fade">
      <NFormItem
        v-if="mode !== 0"
        :label="t('listing.dialogs.conflict.scope')"
        label-placement="left"
        :show-feedback="false"
      >
        <NSelect
          :value="scopes"
          :options="scopeOptions"
          multiple
          filterable
          max-tag-count="responsive"
          @update:value="onScopes"
        />
      </NFormItem>
    </Transition>
  </div>
</template>

<style scoped>
.conflict {
  display: grid;
  gap: var(--nw-sp-2);
}
</style>
