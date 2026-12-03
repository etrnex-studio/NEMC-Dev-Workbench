<script setup lang="ts">
/**
 * 导入压缩包 / 从平台组件创建的配置步：压缩包时选择文件；平台组件时先选组件并下载资源包，
 * 下载失败时说明原因，并可以改为选择本地压缩包（导入后仍关联该组件）。识别后填写名称与仓库选项。
 */
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NForm, NFormItem, NInput, NSpin, NSwitch, NTag } from 'naive-ui'
import { FileArchive, RefreshCw } from 'lucide-vue-next'
import { typesOfFamily } from '@workbench/shared'
import { typeKey } from '../../labels'
import PackList from '../PackList.vue'
import ComponentPicker from './ComponentPicker.vue'
import { NAME_MAX } from './template-form'
import TypeChoice from './TypeChoice.vue'
import { useWizard } from './use-create-wizard'

defineProps<{ platform: boolean }>()
const { t } = useI18n()
const wizard = useWizard()
const model = wizard.archive
const planning = wizard.archivePlanning
</script>

<template>
  <div class="archive">
    <template v-if="platform && !model.component">
      <p class="archive__intro">{{ t('projects.create.platform.intro') }}</p>
      <ComponentPicker @pick="wizard.fetchPlatform" />
    </template>
    <NSpin v-else-if="planning" class="archive__loading">
      <p>
        {{
          platform
            ? t('projects.create.platform.downloading')
            : t('projects.create.archive.unpacking')
        }}
      </p>
    </NSpin>
    <template v-else-if="!model.plan">
      <NAlert v-if="model.error" type="warning" :title="t('projects.create.platform.failed')">
        <p class="archive__error">{{ model.error }}</p>
        <p>{{ t('projects.create.platform.fallback') }}</p>
      </NAlert>
      <p v-else class="archive__intro">{{ t('projects.create.archive.intro') }}</p>
      <div class="archive__actions">
        <NButton type="primary" @click="wizard.chooseArchive">
          <template #icon><FileArchive :size="14" /></template>
          {{ t('projects.create.archive.choose') }}
        </NButton>
        <NButton v-if="model.component" @click="wizard.fetchPlatform(model.component)">
          <template #icon><RefreshCw :size="14" /></template>
          {{ t('projects.create.platform.retry') }}
        </NButton>
      </div>
    </template>
    <template v-else>
      <div class="archive__plan">
        <div class="archive__row">
          <span class="archive__label">{{ t('projects.create.confirm.file') }}</span>
          <span class="mono">{{ model.plan.fileName }}</span>
          <NTag size="small" :bordered="false" type="info">{{ t(typeKey(model.plan.type)) }}</NTag>
          <NTag v-if="model.plan.hasWorld" size="small" :bordered="false">
            {{
              model.plan.worldName
                ? `${t('projects.create.register.world')} · ${model.plan.worldName}`
                : t('projects.create.register.world')
            }}
          </NTag>
        </div>
        <div v-if="model.component" class="archive__row">
          <span class="archive__label">{{ t('projects.create.confirm.component') }}</span>
          <span>{{ model.component.name }}</span>
          <span class="mono muted">{{ model.component.id }}</span>
        </div>
        <PackList v-if="model.plan.packs.length" :packs="model.plan.packs" />
        <span v-else class="muted">{{ t('projects.create.register.noPacks') }}</span>
        <NAlert v-for="w in model.plan.warnings" :key="w" type="warning" :show-icon="false">
          {{ w }}
        </NAlert>
      </div>
      <NForm label-placement="top">
        <NFormItem
          v-if="model.plan.type"
          :label="t('projects.create.typeChoice.label')"
          :feedback="
            model.plan.hasWorld
              ? t('projects.create.typeChoice.world')
              : t('projects.create.typeChoice.packs')
          "
        >
          <TypeChoice
            v-model="model.type"
            :options="typesOfFamily(model.plan.hasWorld ? 'world' : 'packs')"
          />
        </NFormItem>
        <NFormItem :label="t('projects.create.register.name')" required>
          <NInput v-model:value="model.name" :maxlength="NAME_MAX" show-count />
        </NFormItem>
        <NFormItem
          :label="t('projects.create.template.git')"
          :feedback="wizard.gitAvailable.value ? undefined : t('projects.create.gitRequired')"
        >
          <label class="archive__switch">
            <NSwitch v-model:value="model.initGit" :disabled="!wizard.gitAvailable.value" />
            <span>{{ t('projects.create.template.initGit') }}</span>
          </label>
        </NFormItem>
      </NForm>
      <NButton text size="small" class="archive__again" @click="wizard.chooseArchive">
        {{ t('projects.create.archive.rechoose') }}
      </NButton>
    </template>
  </div>
</template>

<style scoped>
.archive {
  display: grid;
  gap: var(--nw-sp-3);
}

.archive__intro,
.archive__error {
  margin: 0;
  color: var(--nw-text-2);
}

.archive__loading {
  padding: var(--nw-sp-6) 0;
  color: var(--nw-text-2);
  text-align: center;
}

.archive__actions {
  display: flex;
  gap: var(--nw-sp-2);
}

.archive__plan {
  display: grid;
  gap: var(--nw-sp-2);
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
}

.archive__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.archive__label {
  min-width: 56px;
  color: var(--nw-text-3);
}

.archive__switch {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.archive__again {
  justify-self: start;
}

.mono {
  font-family: var(--nw-mono);
}

.muted {
  color: var(--nw-text-3);
}
</style>
