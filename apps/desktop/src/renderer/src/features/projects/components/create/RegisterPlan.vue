<script setup lang="ts">
/** 登记已有文件夹：选择文件夹后显示识别结果；确认之前不写任何文件。 */
import { useI18n } from 'vue-i18n'
import {
  NAlert,
  NButton,
  NDescriptions,
  NDescriptionsItem,
  NForm,
  NFormItem,
  NInput,
  NSwitch,
  NTag
} from 'naive-ui'
import { FolderOpen } from 'lucide-vue-next'
import { typesOfFamily } from '@workbench/shared'
import { typeKey } from '../../labels'
import PackList from '../PackList.vue'
import { NAME_MAX } from './template-form'
import TypeChoice from './TypeChoice.vue'
import { useWizard } from './use-create-wizard'

const { t } = useI18n()
const { register: model, planning, choosePlan, gitAvailable } = useWizard()
</script>

<template>
  <div class="plan">
    <p class="plan__intro">{{ t('projects.create.register.intro') }}</p>
    <div v-if="!model.plan" class="plan__choose">
      <NButton type="primary" :loading="planning" @click="choosePlan">
        <template #icon><FolderOpen :size="14" /></template>
        {{ t('projects.create.register.choose') }}
      </NButton>
    </div>
    <template v-else>
      <NDescriptions :column="1" label-placement="left" size="small">
        <NDescriptionsItem :label="t('projects.create.register.path')">
          <span class="mono">{{ model.plan.path }}</span>
        </NDescriptionsItem>
        <NDescriptionsItem :label="t('projects.create.register.type')">
          <span class="plan__type">
            <NTag size="small" :bordered="false" type="info">{{
              t(typeKey(model.plan.type))
            }}</NTag>
            <NTag v-if="model.plan.hasWorld" size="small" :bordered="false">
              {{
                model.plan.worldName
                  ? `${t('projects.create.register.world')} · ${model.plan.worldName}`
                  : t('projects.create.register.world')
              }}
            </NTag>
          </span>
        </NDescriptionsItem>
        <NDescriptionsItem :label="t('projects.create.register.packs')">
          <PackList v-if="model.plan.packs.length" :packs="model.plan.packs" />
          <span v-else class="muted">{{ t('projects.create.register.noPacks') }}</span>
        </NDescriptionsItem>
      </NDescriptions>
      <NAlert v-if="model.plan.warnings.length" type="warning" :show-icon="false">
        <ul class="plan__warnings">
          <li v-for="(warning, i) in model.plan.warnings" :key="i">{{ warning }}</li>
        </ul>
      </NAlert>
      <NAlert v-if="model.plan.alreadyProject" type="info" :show-icon="false">
        {{ t('projects.create.register.alreadyProject') }}
      </NAlert>
      <NAlert v-if="model.plan.repoRoot" type="info" :show-icon="false">
        {{ t('projects.create.register.nestedRepo', { root: model.plan.repoRoot }) }}
      </NAlert>
      <NAlert v-else-if="model.plan.alreadyRepo" type="info" :show-icon="false">
        {{ t('projects.create.register.alreadyRepo') }}
      </NAlert>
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
          :feedback="
            model.plan.alreadyRepo
              ? t('projects.create.register.repoKept')
              : gitAvailable
                ? undefined
                : t('projects.create.gitRequired')
          "
        >
          <label class="plan__switch">
            <NSwitch
              :value="model.plan.alreadyRepo || model.initGit"
              :disabled="model.plan.alreadyRepo || !gitAvailable"
              @update:value="(on: boolean) => (model.initGit = on)"
            />
            <span>{{ t('projects.create.register.initGit') }}</span>
          </label>
        </NFormItem>
      </NForm>
      <div>
        <NButton size="small" :loading="planning" @click="choosePlan">
          <template #icon><FolderOpen :size="14" /></template>
          {{ t('projects.create.register.rechoose') }}
        </NButton>
      </div>
    </template>
  </div>
</template>

<style scoped>
.plan {
  display: grid;
  gap: var(--nw-sp-3);
}

.plan__intro {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-2);
}

.plan__choose {
  display: flex;
  justify-content: center;
  padding: var(--nw-sp-6) 0;
}

.plan__type {
  display: inline-flex;
  gap: var(--nw-sp-1);
}

.plan__warnings {
  margin: 0;
  padding-left: var(--nw-sp-4);
}

.plan__switch {
  display: inline-flex;
  align-items: center;
  gap: var(--nw-sp-2);
}

.mono {
  font-family: var(--nw-mono);
  overflow-wrap: anywhere;
}

.muted {
  color: var(--nw-text-3);
}
</style>
