<script setup lang="ts">
/** 第三步：汇总将要执行的动作，并以文件树预览将要创建或写入的内容。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NDescriptions, NDescriptionsItem } from 'naive-ui'
import { summaryOf, type Translate } from './summary'
import { useWizard } from './use-create-wizard'

const { t } = useI18n()
const wizard = useWizard()
const tr: Translate = (key, values) => (values ? t(key, values) : t(key))

const summary = computed(() =>
  summaryOf(
    {
      method: wizard.method.value,
      template: wizard.template,
      register: wizard.register,
      clone: wizard.clone,
      archive: wizard.archive
    },
    tr
  )
)
</script>

<template>
  <div class="confirm">
    <NDescriptions :column="1" label-placement="left" size="small">
      <NDescriptionsItem v-for="row in summary.rows" :key="row.label" :label="row.label">
        <span :class="{ mono: row.mono }">{{ row.value }}</span>
      </NDescriptionsItem>
    </NDescriptions>
    <pre class="tree">{{ summary.tree }}</pre>
    <NAlert type="info" :show-icon="false">
      <p v-for="note in summary.notes" :key="note" class="confirm__note">{{ note }}</p>
    </NAlert>
  </div>
</template>

<style scoped>
.confirm {
  display: grid;
  gap: var(--nw-sp-3);
}

.mono {
  font-family: var(--nw-mono);
  overflow-wrap: anywhere;
}

.tree {
  margin: 0;
  font-family: var(--nw-mono);
  white-space: pre;
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-base);
  color: var(--nw-text-2);
  font-size: var(--nw-fs-sm);
  line-height: 1.65;
  overflow: auto;
}

.confirm__note {
  margin: 0;
}
</style>
