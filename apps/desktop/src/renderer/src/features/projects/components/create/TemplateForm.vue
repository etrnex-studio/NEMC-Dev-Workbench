<script setup lang="ts">
/** 模板新建的配置：名称、简介、类型、世界设置（地图与联机大厅）、命名空间、包含的包与 Git。 */
import { isWorldType, PROJECT_TYPES } from '@workbench/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCheckbox, NForm, NFormItem, NInput, NSwitch } from 'naive-ui'
import { NAME_MAX, NAMESPACE_MAX, namespaceValid, packsOf } from './template-form'
import TypeChoice from './TypeChoice.vue'
import { useWizard } from './use-create-wizard'
import WorldSettingsFields from './WorldSettingsFields.vue'

const { t } = useI18n()
const { template: model, gitAvailable, setNamespace } = useWizard()

const packs = computed(() => packsOf(model))
const namespaceError = computed(() => model.namespace !== '' && !namespaceValid(model.namespace))
const noPacks = computed(() => !packs.value.behavior && !packs.value.resource)
const packsHint = computed(() => {
  if (model.type === 'texture') return t('projects.create.template.packsTexture')
  if (isWorldType(model.type)) return t('projects.create.template.packsMap')
  return noPacks.value ? t('projects.create.template.packsRequired') : ''
})

const setBehavior = (on: boolean): void => void (model.includeBehavior = on)
const setResource = (on: boolean): void => void (model.includeResource = on)
</script>

<template>
  <NForm label-placement="top" class="form">
    <div class="form__row">
      <NFormItem :label="t('projects.create.template.name')" required>
        <NInput
          v-model:value="model.name"
          :maxlength="NAME_MAX"
          show-count
          :placeholder="t('projects.create.template.namePlaceholder')"
        />
      </NFormItem>
      <NFormItem
        :label="t('projects.create.template.namespace')"
        required
        :validation-status="namespaceError ? 'error' : undefined"
        :feedback="
          namespaceError
            ? t('projects.create.template.namespaceInvalid')
            : t('projects.create.template.namespaceHelp')
        "
      >
        <NInput
          :value="model.namespace"
          class="mono"
          :maxlength="NAMESPACE_MAX"
          @update:value="setNamespace"
        />
      </NFormItem>
    </div>
    <NFormItem :label="t('projects.create.template.description')">
      <NInput
        v-model:value="model.description"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 4 }"
        :placeholder="t('projects.create.template.descriptionPlaceholder')"
      />
    </NFormItem>
    <NFormItem
      :label="t('projects.create.template.type')"
      :feedback="isWorldType(model.type) ? t('projects.create.template.mapNote') : undefined"
    >
      <TypeChoice v-model="model.type" :options="PROJECT_TYPES" />
    </NFormItem>
    <WorldSettingsFields v-if="isWorldType(model.type)" v-model="model.world" />
    <NFormItem
      :label="t('projects.create.template.packs')"
      :validation-status="noPacks ? 'error' : undefined"
      :feedback="packsHint || undefined"
    >
      <div class="form__checks">
        <NCheckbox :checked="packs.behavior" :disabled="packs.locked" @update:checked="setBehavior">
          {{ t('projects.create.template.behavior') }}
        </NCheckbox>
        <NCheckbox :checked="packs.resource" :disabled="packs.locked" @update:checked="setResource">
          {{ t('projects.create.template.resource') }}
        </NCheckbox>
      </div>
    </NFormItem>
    <NFormItem
      :label="t('projects.create.template.git')"
      :feedback="gitAvailable ? undefined : t('projects.create.gitRequired')"
    >
      <label class="form__switch">
        <NSwitch v-model:value="model.initGit" :disabled="!gitAvailable" />
        <span>{{ t('projects.create.template.initGit') }}</span>
      </label>
    </NFormItem>
  </NForm>
</template>

<style scoped>
.form__row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--nw-sp-4);
}

.form__checks {
  display: flex;
  gap: var(--nw-sp-5);
}

.form__switch {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.mono :deep(input) {
  font-family: var(--nw-mono);
}
</style>
