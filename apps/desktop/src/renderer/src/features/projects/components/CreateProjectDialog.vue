<script setup lang="ts">
/** 新建或导入项目：选择方式 → 配置 → 确认三步；从 MC Studio 导入转到单独的页面。 */
import { provide, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NStep, NSteps } from 'naive-ui'
import { Check } from 'lucide-vue-next'
import type { ProjectCard } from '../../../../../shared/dto/projects'
import AppDialog from '../../../components/base/AppDialog.vue'
import ArchiveForm from './create/ArchiveForm.vue'
import CloneForm from './create/CloneForm.vue'
import CloneProgress from './create/CloneProgress.vue'
import ConfirmSummary from './create/ConfirmSummary.vue'
import MethodGrid from './create/MethodGrid.vue'
import RegisterPlan from './create/RegisterPlan.vue'
import TemplateForm from './create/TemplateForm.vue'
import { useCreateWizard, WIZARD, type CreateMethod } from './create/use-create-wizard'

const STEPS = ['method', 'config', 'confirm'] as const

const props = defineProps<{ show: boolean; gitAvailable: boolean; githubSignedIn: boolean }>()
const emit = defineEmits<{ close: []; created: [project: ProjectCard] }>()
const { t } = useI18n()
const router = useRouter()
const wizard = useCreateWizard(() => props.gitAvailable)
const { step, method, submitting, canNext } = wizard
provide(WIZARD, wizard)

watch(
  () => props.show,
  (show) => show && wizard.reset()
)

function pick(value: CreateMethod | 'mcstudio'): void {
  if (value !== 'mcstudio') return wizard.choose(value)
  emit('close')
  void router.push({ name: 'projectsImportMcStudio' })
}

async function submit(): Promise<void> {
  const project = await wizard.submit()
  if (!project) return
  emit('created', project)
  emit('close')
  void router.push({ name: 'projectDetail', params: { id: project.id } })
}
</script>

<template>
  <AppDialog
    :show="show"
    :title="t('projects.create.title')"
    size="lg"
    :mask-closable="false"
    :closable="!submitting"
    @close="emit('close')"
  >
    <div class="wizard">
      <p class="wizard__subtitle">{{ t('projects.create.subtitle') }}</p>
      <NSteps :current="step + 1" size="small">
        <NStep v-for="s in STEPS" :key="s" :title="t(`projects.create.steps.${s}`)" />
      </NSteps>
      <Transition name="nw-fade" mode="out-in">
        <MethodGrid
          v-if="step === 0"
          :value="method"
          :git-available="gitAvailable"
          @select="pick"
        />
        <TemplateForm v-else-if="step === 1 && method === 'template'" />
        <RegisterPlan v-else-if="step === 1 && method === 'register'" />
        <ArchiveForm
          v-else-if="step === 1 && (method === 'archive' || method === 'platform')"
          :platform="method === 'platform'"
        />
        <CloneForm
          v-else-if="step === 1 && method === 'clone'"
          :github-signed-in="githubSignedIn"
          @leave="emit('close')"
        />
        <ConfirmSummary v-else />
      </Transition>
      <CloneProgress v-if="submitting && method === 'clone'" />
    </div>
    <template #action>
      <div class="wizard__actions">
        <NButton :disabled="submitting" @click="emit('close')">{{ t('common.cancel') }}</NButton>
        <NButton v-if="step > 0" :disabled="submitting" @click="wizard.prev">
          {{ t('projects.create.prev') }}
        </NButton>
        <NButton
          v-if="step < STEPS.length - 1"
          type="primary"
          :disabled="!canNext"
          @click="wizard.next"
        >
          {{ t('projects.create.next') }}
        </NButton>
        <NButton v-else type="primary" :loading="submitting" @click="submit">
          <template #icon><Check :size="14" /></template>
          {{ t('projects.create.submit') }}
        </NButton>
      </div>
    </template>
  </AppDialog>
</template>

<style scoped>
.wizard {
  display: grid;
  gap: var(--nw-sp-4);
}

.wizard__subtitle {
  margin: 0;
  font-size: var(--nw-fs-sm);
  color: var(--nw-text-3);
}

.wizard__actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--nw-sp-2);
}
</style>
