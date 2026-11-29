<script setup lang="ts">
/** 测试存档表单字段：新建与编辑共用；编辑时锁定隔离方式，世界已创建时锁定世界类型与种子。 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NCheckbox, NForm, NFormItem, NInput, NInputNumber, NSelect, NTab, NTabs } from 'naive-ui'
import type { DevPacksOverview } from '../../../../../../../shared/dto/devpacks'
import type { ProjectCard } from '../../../../../../../shared/dto/projects'
import type {
  TestGameMode,
  TestIsolation,
  TestWorldOptions,
  TestWorldType
} from '../../../../../../../shared/dto/testing'
import type { TestForm } from '../../../composables/use-testing'

const props = withDefaults(
  defineProps<{
    devpacks: DevPacksOverview | null
    companions: readonly ProjectCard[]
    mapProject: boolean
    editing?: boolean
    /** 世界已经在游戏里创建过：锁定世界类型与种子。 */
    worldLocked?: boolean
    nameTaken: boolean
    showPrereq?: boolean
    prerequisiteCount?: number
    missing?: readonly string[]
  }>(),
  { editing: false, worldLocked: false, showPrereq: false, prerequisiteCount: 0, missing: () => [] }
)
const form = defineModel<TestForm>({ required: true })
const autoPrereq = defineModel<boolean>('autoPrereq', { default: false })
const { t } = useI18n()

const ISOLATIONS: readonly TestIsolation[] = ['full', 'worlds', 'none']
const MODES: readonly TestGameMode[] = ['creative', 'survival', 'adventure']
const TYPES: readonly TestWorldType[] = ['infinite', 'flat', 'old']
const RULES = ['cheats', 'keepInventory', 'daylightCycle', 'weatherCycle'] as const

const packOptions = computed(() => [
  { label: t('projects.testing.defaultDevpack'), value: '' },
  ...(props.devpacks?.versions ?? [])
    .filter((v) => v.status !== 'incomplete')
    .map((v) => ({
      label: [
        v.version,
        v.isLatest ? t('projects.testing.latest') : '',
        v.isDefault ? t('projects.testing.isDefault') : ''
      ]
        .filter(Boolean)
        .join(' · '),
      value: v.path
    }))
])
const projectOptions = computed(() => props.companions.map((p) => ({ label: p.name, value: p.id })))
const devpack = computed({
  get: () => form.value.devpackPath ?? '',
  set: (value: string) => (form.value.devpackPath = value || null)
})
const option = <K extends keyof TestWorldOptions>(key: K, value: TestWorldOptions[K]) =>
  (form.value.options = { ...form.value.options, [key]: value })
const lockWorld = computed(() => props.mapProject || props.worldLocked)
</script>

<template>
  <NForm label-placement="left" label-width="auto" size="small" class="form">
    <NFormItem
      :label="t('projects.testing.saveName')"
      :show-feedback="nameTaken"
      :validation-status="nameTaken ? 'error' : undefined"
      :feedback="nameTaken ? t('projects.testing.nameTaken') : undefined"
    >
      <NInput v-model:value="form.name" :maxlength="64" />
    </NFormItem>
    <NFormItem :label="t('projects.testing.isolation')" :show-feedback="false">
      <div class="field">
        <NTabs
          :value="form.isolation"
          type="segment"
          size="small"
          class="segment"
          :disabled="editing"
          @update:value="(v: TestIsolation) => (form.isolation = v)"
        >
          <NTab v-for="i in ISOLATIONS" :key="i" :name="i" :disabled="editing">
            {{ t(`projects.testing.isolations.${i}`) }}
          </NTab>
        </NTabs>
        <span class="hint">
          {{
            editing
              ? t('projects.testing.fixedIsolation')
              : t(`projects.testing.isolationHints.${form.isolation}`)
          }}
        </span>
      </div>
    </NFormItem>
    <NFormItem :label="t('projects.testing.gameMode')" :show-feedback="false">
      <NTabs
        :value="form.options.gameMode"
        type="segment"
        size="small"
        class="segment"
        @update:value="(v: TestGameMode) => option('gameMode', v)"
      >
        <NTab v-for="m in MODES" :key="m" :name="m">{{ t(`projects.testing.modes.${m}`) }}</NTab>
      </NTabs>
    </NFormItem>
    <NFormItem :label="t('projects.testing.worldType')" :show-feedback="false">
      <div class="field">
        <NTabs
          :value="form.options.worldType"
          type="segment"
          size="small"
          class="segment"
          :disabled="lockWorld"
          @update:value="(v: TestWorldType) => option('worldType', v)"
        >
          <NTab v-for="w in TYPES" :key="w" :name="w" :disabled="lockWorld">
            {{ t(`projects.testing.worldTypes.${w}`) }}
          </NTab>
        </NTabs>
        <span v-if="mapProject" class="hint">{{ t('projects.testing.mapLocked') }}</span>
        <span v-else-if="worldLocked" class="hint">{{ t('projects.testing.worldLocked') }}</span>
      </div>
    </NFormItem>
    <NFormItem :label="t('projects.testing.seed')" :show-feedback="false">
      <NInputNumber
        :value="form.options.seed"
        :show-button="false"
        clearable
        :disabled="lockWorld"
        :placeholder="t('projects.testing.seedRandom')"
        @update:value="(v: number | null) => option('seed', v === null ? null : Math.trunc(v))"
      />
    </NFormItem>
    <NFormItem :label="t('projects.testing.rules')" :show-feedback="false">
      <div class="rules">
        <NCheckbox
          v-for="r in RULES"
          :key="r"
          :checked="form.options[r]"
          @update:checked="(v: boolean) => option(r, v)"
        >
          {{ t(`projects.testing.ruleNames.${r}`) }}
        </NCheckbox>
      </div>
    </NFormItem>
    <NFormItem :label="t('projects.testing.redeploy')" :show-feedback="false">
      <div class="field">
        <NCheckbox v-model:checked="form.resetWorld" :disabled="!mapProject || editing">
          {{ t('projects.testing.redeployDesc') }}
        </NCheckbox>
        <span v-if="!mapProject" class="hint">{{ t('projects.testing.redeployMapOnly') }}</span>
      </div>
    </NFormItem>
    <NFormItem :label="t('projects.testing.extraProjects')" :show-feedback="false">
      <NSelect
        v-model:value="form.extraProjectIds"
        multiple
        filterable
        clearable
        :options="projectOptions"
        :placeholder="t('projects.testing.extraPlaceholder')"
      />
    </NFormItem>
    <NFormItem
      v-if="showPrereq && (prerequisiteCount || missing.length)"
      label=" "
      :show-feedback="false"
    >
      <div class="field">
        <NCheckbox v-model:checked="autoPrereq" :disabled="prerequisiteCount === 0">
          {{ t('projects.testing.autoPrereq', { n: prerequisiteCount }) }}
        </NCheckbox>
        <span v-if="missing.length" class="missing">
          {{
            t('projects.testing.missingPrereq', {
              names: missing.join(t('projects.testing.separator'))
            })
          }}
        </span>
      </div>
    </NFormItem>
    <NFormItem :label="t('projects.testing.devpack')" :show-feedback="false">
      <NSelect v-model:value="devpack" :options="packOptions" />
    </NFormItem>
  </NForm>
</template>

<style scoped>
.form {
  display: grid;
  gap: var(--nw-sp-3);
}

.segment {
  width: auto;
}

.field {
  display: grid;
  gap: var(--nw-sp-1);
}

.rules {
  display: flex;
  flex-wrap: wrap;
  gap: var(--nw-sp-2) var(--nw-sp-4);
}

.missing {
  color: var(--nw-warning);
  font-size: var(--nw-fs-sm);
}

.hint {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-sm);
}
</style>
