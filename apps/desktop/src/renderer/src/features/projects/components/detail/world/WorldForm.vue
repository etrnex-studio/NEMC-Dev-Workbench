<script setup lang="ts">
/**
 * 信息页的世界设置：世界名称、游戏模式、难度、世界类型与种子（世界没进入过时才能改）、允许作弊、
 * 常用游戏规则与实验性玩法（只列出 level.dat 里已有的开关）。
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCheckbox, NFormItem, NInput } from 'naive-ui'
import WorldSettingsFields from '../../create/WorldSettingsFields.vue'
import { WORLD_NAME_MAX, type WorldEditForm } from './world-form'

defineProps<{ neverEntered: boolean }>()
const model = defineModel<WorldEditForm>({ required: true })
const { t, te } = useI18n()

/** 常用游戏规则的显示顺序。 */
const RULE_ORDER: readonly string[] = [
  'keepinventory',
  'domobspawning',
  'dodaylightcycle',
  'doweathercycle',
  'dofiretick',
  'mobgriefing',
  'showcoordinates',
  'showdeathmessages'
]
const rank = (key: string): number => {
  const index = RULE_ORDER.indexOf(key)
  return index < 0 ? RULE_ORDER.length : index
}
const rules = computed(() => Object.keys(model.value.rules).sort((a, b) => rank(a) - rank(b)))
const experiments = computed(() => Object.keys(model.value.experiments).sort())
const ruleName = (key: string): string => {
  const label = `projects.info.world.ruleNames.${key}`
  return te(label) ? t(label) : key
}
const setRule = (key: string, on: boolean): void => void (model.value.rules[key] = on)
const setExperiment = (key: string, on: boolean): void => void (model.value.experiments[key] = on)
</script>

<template>
  <div class="form">
    <NFormItem
      :label="t('projects.info.world.levelName')"
      :validation-status="model.name.trim() ? undefined : 'error'"
      :show-feedback="false"
    >
      <NInput v-model:value="model.name" :maxlength="WORLD_NAME_MAX" show-count />
    </NFormItem>
    <WorldSettingsFields v-model="model.settings" :shape-locked="!neverEntered" seed-required />
    <NFormItem :label="t('projects.info.world.rules')" :show-feedback="false">
      <div v-if="rules.length" class="flags">
        <NCheckbox
          v-for="key in rules"
          :key="key"
          :checked="model.rules[key]"
          @update:checked="(on: boolean) => setRule(key, on)"
        >
          {{ ruleName(key) }}
        </NCheckbox>
      </div>
      <span v-else class="muted">{{ t('projects.info.world.noRules') }}</span>
    </NFormItem>
    <NFormItem :label="t('projects.info.world.experiments')" :show-feedback="false">
      <div v-if="experiments.length" class="flags">
        <NCheckbox
          v-for="key in experiments"
          :key="key"
          :checked="model.experiments[key]"
          @update:checked="(on: boolean) => setExperiment(key, on)"
        >
          <span class="mono">{{ key }}</span>
        </NCheckbox>
      </div>
      <span v-else class="muted">{{ t('projects.info.world.noExperiments') }}</span>
    </NFormItem>
  </div>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--nw-sp-3);
}

/* 开关按列对齐，不随文字长短参差；每行与输入框等高，第一行和左侧标签对齐 */
.flags {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(168px, 1fr));
  grid-auto-rows: var(--n-blank-height);
  align-items: center;
  column-gap: var(--nw-sp-4);
  width: 100%;
}

.muted {
  color: var(--nw-text-3);
}

.mono {
  font-family: var(--nw-mono);
}
</style>
