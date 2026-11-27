<script setup lang="ts">
/** 世界设置：游戏模式、难度、世界类型、种子与允许作弊，单列排开；新建项目、创建世界与信息页共用。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCheckbox, NFormItem, NInput, NTab, NTabs } from 'naive-ui'
import {
  choiceKey,
  SEED_MAX,
  seedValid,
  WORLD_CHOICES,
  type WorldChoice,
  type WorldSettingsForm
} from './world-settings'

const props = defineProps<{
  /** 世界已经在游戏里进入过：种子与世界类型锁定。 */
  shapeLocked?: boolean
  /** 种子不能留空（信息页）；否则留空为随机。 */
  seedRequired?: boolean
}>()
const model = defineModel<WorldSettingsForm>({ required: true })
const { t, te } = useI18n()

const CHOICES: readonly WorldChoice[] = ['gameType', 'difficulty', 'generator']

// 未知的编号原样显示
const nameOf = (choice: WorldChoice, value: number): string => {
  const key = choiceKey(choice, value)
  return te(key) ? t(key) : String(value)
}
/** 可选的取值；当前值不在其中时追加为锁定的一项。 */
const valuesOf = (choice: WorldChoice): readonly number[] => {
  const values = WORLD_CHOICES[choice]
  const current = model.value[choice]
  return values.includes(current) ? values : [...values, current]
}
const locked = (choice: WorldChoice, value: number): boolean =>
  !WORLD_CHOICES[choice].includes(value) || (choice === 'generator' && props.shapeLocked)
const set = (choice: WorldChoice, value: number): void => void (model.value[choice] = value)

const seedError = computed(
  () =>
    !seedValid(model.value.seed) || (props.seedRequired === true && model.value.seed.trim() === '')
)
const seedHint = computed(() => {
  if (seedError.value) return t('projects.info.world.seedInvalid')
  if (props.shapeLocked) return t('projects.info.world.shapeLocked')
  return props.seedRequired ? '' : t('projects.info.world.seedRandom')
})
</script>

<template>
  <div class="world-fields">
    <NFormItem
      v-for="choice in CHOICES"
      :key="choice"
      :label="t(`projects.info.world.${choice}`)"
      :show-feedback="false"
    >
      <NTabs
        :value="model[choice]"
        type="segment"
        size="small"
        class="segment"
        @update:value="(v: number) => set(choice, v)"
      >
        <NTab v-for="v in valuesOf(choice)" :key="v" :name="v" :disabled="locked(choice, v)">
          {{ nameOf(choice, v) }}
        </NTab>
      </NTabs>
    </NFormItem>
    <NFormItem
      :label="t('projects.info.world.seed')"
      :validation-status="seedError ? 'error' : undefined"
      :feedback="seedHint"
      :show-feedback="seedHint !== ''"
    >
      <NInput
        v-model:value="model.seed"
        class="mono"
        :maxlength="SEED_MAX"
        :disabled="shapeLocked"
        :placeholder="seedRequired ? '' : t('projects.info.world.seedPlaceholder')"
      />
    </NFormItem>
    <NFormItem :label="t('projects.info.world.cheats')" :show-feedback="false">
      <NCheckbox v-model:checked="model.cheats">{{ t('projects.info.world.cheatsOn') }}</NCheckbox>
    </NFormItem>
  </div>
</template>

<style scoped>
.world-fields {
  display: grid;
  gap: var(--nw-sp-3);
}

.segment {
  width: auto;
}

.mono :deep(input) {
  font-family: var(--nw-mono);
}
</style>
