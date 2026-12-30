<script setup lang="ts">
/**
 * 包与版本：统一的版本号，以及各包 manifest 的名称、描述与最低引擎版本；只替换这些值，注释与格式保留。
 * 世界类项目按容器分组；可以添加、移除包与重新生成包的 UUID，每次变化后主进程同步包列表。
 */
import { computed, reactive, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NFormItem, NInput, NTag } from 'naive-ui'
import { Dices, ListRestart, Plus, ScanSearch } from 'lucide-vue-next'
import { PROJECT_KINDS, type PackKind } from '@workbench/shared'
import type { ProjectDetail } from '../../../../../../../shared/dto/projects'
import { useProjectInfo, VERSION } from '../../../composables/use-project-info'
import { useUuidRegenerate } from '../../../composables/use-uuid-regenerate'
import { PACK_TONES } from '../../../labels'
import AddPackDialog from './AddPackDialog.vue'
import { containerOf, layoutOf } from './pack-layout'
import { formOf, mixedVersions, packsChange, type PackForm } from './packs-change'
import RegenerateUuidDialog from './RegenerateUuidDialog.vue'
import CardTitle from '../../../../../components/base/CardTitle.vue'

const props = defineProps<{ project: ProjectDetail }>()
const emit = defineEmits<{ changed: [detail: ProjectDetail] }>()
const { t } = useI18n()
const info = useProjectInfo(toRef(props, 'project'), (next) => emit('changed', next))
const regen = useUuidRegenerate(toRef(props, 'project'), (next) => emit('changed', next))
const adding = ref(false)

const version = ref('')
const packs = reactive<PackForm[]>([])
function reset(): void {
  version.value = props.project.version ?? ''
  packs.splice(0, packs.length, ...formOf(props.project.packs))
}
watch(() => props.project, reset, { immediate: true })

const versionOk = computed(() => VERSION.test(version.value.trim()))
const engineOk = (value: string) => !value.trim() || VERSION.test(value.trim())
const valid = computed(
  () => versionOk.value && packs.every((p) => p.name.trim() && engineOk(p.minEngine))
)
const change = computed(() => packsChange(props.project.packs, { version: version.value, packs }))
const versions = computed(() =>
  props.project.packs.map((p) => `${p.path} ${p.version}`).join(' · ')
)

const layout = computed(() => layoutOf(props.project))
const kinds = computed<readonly PackKind[]>(() =>
  props.project.type ? PROJECT_KINDS[props.project.type].packKinds : ['behavior', 'resource']
)
/** 世界类项目按容器分组（行为包 behavior_packs/、资源包 resource_packs/），其他类型不分组。 */
const groups = computed(() => {
  if (!layout.value.world) return [{ key: 'all', kind: null, container: '', packs }]
  return kinds.value
    .map((kind) => ({
      key: kind,
      kind,
      container: containerOf(layout.value, kind),
      packs: packs.filter((p) => p.kind === kind)
    }))
    .filter((g) => g.packs.length)
})

/** 重新生成 UUID 时锁定：正在保存、正在读取预览。 */
const busy = computed(
  () => info.saving.value || regen.saving.value || regen.planning.value !== null
)

const save = () => change.value && info.savePacks(change.value)
async function add(input: { kind: PackKind; name: string; folder: string }): Promise<void> {
  if (await info.addPack(input)) adding.value = false
}
</script>

<template>
  <NCard>
    <template #header>
      <CardTitle :title="t('projects.info.packs.title')" :help="t('projects.info.packs.desc')" />
    </template>
    <template #header-extra>
      <div class="actions">
        <NButton size="small" quaternary :disabled="info.saving.value" @click="adding = true">
          <template #icon><Plus :size="14" /></template>
          {{ t('projects.info.packs.add') }}
        </NButton>
        <NButton
          size="small"
          quaternary
          :disabled="info.saving.value"
          :title="t('projects.info.packs.rescanHint')"
          @click="info.rescanPacks"
        >
          <template #icon><ScanSearch :size="14" /></template>
          {{ t('projects.info.packs.rescan') }}
        </NButton>
        <NButton
          v-if="!layout.world"
          size="small"
          quaternary
          :disabled="info.saving.value"
          :title="t('projects.info.packs.syncHint')"
          @click="info.syncPackLists"
        >
          <template #icon><ListRestart :size="14" /></template>
          {{ t('projects.info.packs.syncLists') }}
        </NButton>
        <NButton size="small" quaternary :disabled="!change || info.saving.value" @click="reset">
          {{ t('projects.info.revert') }}
        </NButton>
        <NButton
          size="small"
          type="primary"
          :disabled="!change || !valid"
          :loading="info.saving.value"
          @click="save"
        >
          {{ t('projects.info.save') }}
        </NButton>
      </div>
    </template>
    <p v-if="!project.packs.length" class="desc">{{ t('projects.detail.packs.empty') }}</p>
    <template v-else>
      <NFormItem
        :label="t('projects.info.packs.version')"
        :feedback="t('projects.info.packs.versionHint')"
        :validation-status="versionOk ? undefined : 'error'"
      >
        <NInput
          v-model:value="version"
          class="version__input"
          :placeholder="t('projects.info.packs.versionPlaceholder')"
        />
      </NFormItem>
      <NAlert v-if="mixedVersions(project.packs)" type="warning" :show-icon="false" class="mixed">
        {{ t('projects.info.packs.mixed', { versions }) }}
      </NAlert>
      <div v-for="g in groups" :key="g.key" class="group">
        <div v-if="g.kind" class="group__title">
          <span>{{ t(`projects.packKinds.${g.kind}`) }}</span>
          <span class="mono group__path">{{ g.container }}</span>
        </div>
        <section v-for="(p, i) in g.packs" :key="p.path" class="pack nw-rise" :style="{ '--i': i }">
          <header class="pack__head">
            <NTag size="small" :bordered="false" :type="PACK_TONES[p.kind]">
              {{ t(`projects.packKinds.${p.kind}`) }}
            </NTag>
            <span class="mono">{{ p.path }}</span>
            <NButton
              size="small"
              text
              class="pack__random"
              :disabled="!p.uuid || !!change || busy"
              :loading="regen.planning.value === p.path"
              :title="
                t(change ? 'projects.info.packs.uuid.unsaved' : 'projects.info.packs.uuid.hint')
              "
              @click="regen.open(p.path)"
            >
              <template #icon><Dices :size="14" /></template>
              {{ t('projects.info.packs.uuid.random') }}
            </NButton>
            <span class="mono pack__uuid">{{ p.uuid }}</span>
            <NButton
              size="small"
              text
              type="error"
              :disabled="info.saving.value"
              @click="info.removePack(p.path)"
            >
              {{ t('projects.info.packs.remove') }}
            </NButton>
          </header>
          <div class="pack__row">
            <NFormItem
              :label="t('projects.info.packs.name')"
              :validation-status="p.name.trim() ? undefined : 'error'"
              :show-feedback="false"
            >
              <NInput v-model:value="p.name" :maxlength="100" />
            </NFormItem>
            <NFormItem
              :label="t('projects.info.packs.minEngine')"
              :validation-status="engineOk(p.minEngine) ? undefined : 'error'"
              :show-feedback="false"
            >
              <NInput
                v-model:value="p.minEngine"
                :placeholder="t('projects.info.packs.minEnginePlaceholder')"
              />
            </NFormItem>
          </div>
          <NFormItem :label="t('projects.info.packs.description')" :show-feedback="false">
            <NInput
              v-model:value="p.description"
              type="textarea"
              :maxlength="1000"
              :autosize="{ minRows: 2, maxRows: 6 }"
            />
          </NFormItem>
        </section>
      </div>
    </template>
    <AddPackDialog
      :show="adding"
      :busy="info.saving.value"
      :project="project"
      @close="adding = false"
      @submit="add"
    />
    <RegenerateUuidDialog
      :plan="regen.plan.value"
      :busy="regen.saving.value"
      @close="regen.close"
      @submit="regen.apply"
    />
  </NCard>
</template>

<style scoped>
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}

.desc {
  margin: 0 0 var(--nw-sp-3);
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

/* 只限制输入框的宽度，提示行按卡片宽度排开 */
.version__input {
  max-width: 280px;
}

.mixed {
  margin-bottom: var(--nw-sp-3);
}

.group {
  display: grid;
  gap: var(--nw-sp-3);
  margin-top: var(--nw-sp-4);
}

.group + .group {
  margin-top: var(--nw-sp-5);
}

.group__title {
  display: flex;
  align-items: baseline;
  gap: var(--nw-sp-2);
  color: var(--nw-text-2);
  font-weight: 600;
}

.group__path {
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
  font-weight: normal;
}

.pack {
  display: grid;
  gap: var(--nw-sp-3);
  padding: var(--nw-sp-3);
  border: 1px solid var(--nw-border);
  border-radius: var(--nw-radius-md);
  background: var(--nw-bg-panel);
}

.pack__head {
  display: flex;
  align-items: center;
  gap: var(--nw-sp-2);
  min-width: 0;
}

.pack__head :deep(.n-tag),
.pack__head :deep(.n-button) {
  flex: none;
  white-space: nowrap;
}

.pack__random {
  flex: none;
  margin-left: auto;
}

.pack__uuid {
  min-width: 0;
  color: var(--nw-text-3);
  font-size: var(--nw-fs-xs);
}

.pack__row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: var(--nw-sp-3);
}

.mono {
  font-family: var(--nw-mono);
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}
</style>
