/** 新建或导入向导的状态：所选方式、各方式的表单、步骤切换与提交；由弹窗提供给各步骤组件。 */
import { computed, inject, reactive, ref, watch, type InjectionKey, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { Result } from '@workbench/shared'
import type {
  ProjectCard,
  ProjectType,
  RegisterPlanView
} from '../../../../../../shared/dto/projects'
import { useRequest } from '../../../../composables/use-request'
import { projectsApi } from '../../projects-api'
import { useArchivePlan, type ArchiveModel } from './use-archive-plan'
import {
  NAME_MAX,
  blankTemplate,
  namespaceFrom,
  templateValid,
  toCreateInput,
  type TemplateModel
} from './template-form'

export type CreateMethod = 'template' | 'register' | 'clone' | 'archive' | 'platform'
/** 第一步中的全部方式；MC Studio 导入转到单独页面。 */
export type MethodKey = CreateMethod | 'mcstudio'

export interface RegisterModel {
  plan: RegisterPlanView | null
  name: string
  initGit: boolean
  /** 登记为哪种类型：按识别结果预选，可以在同一类内改选。 */
  type: ProjectType | null
}

interface Sources {
  readonly method: Ref<CreateMethod | null>
  readonly template: TemplateModel
  readonly register: RegisterModel
  readonly clone: { url: string }
  readonly archive: ArchiveModel
}

const isArchive = (m: CreateMethod | null): boolean => m === 'archive' || m === 'platform'

const HTTPS_URL = /^https:\/\/[^\s/]+\/\S+$/
const LAST_STEP = 2

export const cloneUrlValid = (url: string): boolean => HTTPS_URL.test(url.trim())

function registerValid(model: RegisterModel): boolean {
  const name = model.name.trim()
  return model.plan !== null && name.length > 0 && name.length <= NAME_MAX
}

function archiveValid(model: ArchiveModel): boolean {
  const name = model.name.trim()
  return model.plan !== null && name.length > 0 && name.length <= NAME_MAX
}

function isValid(s: Sources): boolean {
  if (isArchive(s.method.value)) return archiveValid(s.archive)
  if (s.method.value === 'template') return templateValid(s.template)
  if (s.method.value === 'register') return registerValid(s.register)
  return s.method.value === 'clone' && cloneUrlValid(s.clone.url)
}

function archiveCall(m: ArchiveModel): (() => Promise<Result<ProjectCard>>) | null {
  if (!m.plan) return null
  const request = { planId: m.plan.planId, name: m.name.trim(), initGit: m.initGit, type: m.type }
  return () => projectsApi.importArchive(request)
}

function submitCall(s: Sources): (() => Promise<Result<ProjectCard>>) | null {
  if (isArchive(s.method.value)) return archiveCall(s.archive)
  const plan = s.register.plan
  if (s.method.value === 'template') {
    const input = toCreateInput(s.template)
    return () => projectsApi.create(input)
  }
  if (s.method.value === 'register' && plan) {
    const request = {
      planId: plan.planId,
      name: s.register.name.trim(),
      initGit: s.register.initGit && !plan.alreadyRepo,
      type: s.register.type
    }
    return () => projectsApi.register(request)
  }
  const url = s.clone.url.trim()
  return s.method.value === 'clone' ? () => projectsApi.clone(url) : null
}

/** 原位置登记：经系统对话框选择文件夹，取得只读的登记计划。 */
function useRegisterPlan(gitAvailable: () => boolean) {
  const { run } = useRequest()
  const model = reactive<RegisterModel>({ plan: null, name: '', initGit: false, type: null })
  const planning = ref(false)

  async function choose(): Promise<void> {
    planning.value = true
    try {
      const plan = await run(projectsApi.planRegister)
      if (plan)
        Object.assign(model, { plan, name: plan.name, initGit: gitAvailable(), type: plan.type })
    } finally {
      planning.value = false
    }
  }

  const reset = (): void =>
    void Object.assign(model, { plan: null, name: '', initGit: false, type: null })
  return { model, planning, choose, reset }
}

function useSubmit(sources: Sources) {
  const { run } = useRequest()
  const { t } = useI18n()
  const message = useMessage()
  const busy = ref(false)

  async function submit(): Promise<ProjectCard | undefined> {
    const call = submitCall(sources)
    if (!call) return undefined
    busy.value = true
    try {
      const project = await run(call)
      if (project) message.success(t('projects.toast.created', { name: project.name }))
      return project
    } finally {
      busy.value = false
    }
  }

  return { busy, submit }
}

/** 命名空间没有手动修改时随名称生成。 */
function syncNamespace(template: TemplateModel): void {
  watch(
    () => template.name,
    (name) => {
      if (!template.namespaceEdited) template.namespace = namespaceFrom(name)
    }
  )
}

export function useCreateWizard(gitAvailable: () => boolean) {
  const step = ref(0)
  const method = ref<CreateMethod | null>(null)
  const template = reactive<TemplateModel>(blankTemplate(false))
  const register = useRegisterPlan(gitAvailable)
  const clone = reactive({ url: '' })
  const archive = useArchivePlan(gitAvailable)
  const sources: Sources = {
    method,
    template,
    register: register.model,
    clone,
    archive: archive.model
  }
  const { busy: submitting, submit } = useSubmit(sources)
  const canNext = computed(() => (step.value === 0 ? method.value !== null : isValid(sources)))

  syncNamespace(template)

  function reset(): void {
    step.value = 0
    method.value = null
    Object.assign(template, blankTemplate(gitAvailable()))
    register.reset()
    archive.reset()
    clone.url = ''
  }

  return {
    step,
    method,
    template,
    register: register.model,
    clone,
    archive: archive.model,
    archivePlanning: archive.planning,
    chooseArchive: archive.chooseLocal,
    fetchPlatform: archive.fetchPlatform,
    planning: register.planning,
    submitting,
    canNext,
    gitAvailable: computed(gitAvailable),
    reset,
    submit,
    choosePlan: register.choose,
    choose(value: CreateMethod): void {
      if (value !== method.value) archive.reset()
      method.value = value
    },
    setNamespace(value: string): void {
      template.namespace = value
      template.namespaceEdited = value !== ''
    },
    next(): void {
      if (canNext.value) step.value = Math.min(step.value + 1, LAST_STEP)
    },
    prev(): void {
      step.value = Math.max(step.value - 1, 0)
    }
  }
}

type CreateWizard = ReturnType<typeof useCreateWizard>

export const WIZARD: InjectionKey<CreateWizard> = Symbol('create-wizard')

export function useWizard(): CreateWizard {
  const wizard = inject(WIZARD)
  if (!wizard) throw new Error('useWizard 只能在新建或导入弹窗内使用')
  return wizard
}
