import { isOk } from '@workbench/shared'
import { computed, h, reactive, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useDialog, useMessage } from 'naive-ui'
import type { Failure, Result } from '@workbench/shared'
import type { MemberConfigView, MemberView } from '../../../../../shared/dto/developer'
import { useRequest } from '../../../composables/use-request'
import { developerApi } from '../developer-api'

export interface PermissionForm {
  core: boolean
  beta: boolean
  developer: boolean
  develop: boolean
  online: boolean
  download: boolean
}

type Field = keyof PermissionForm

const FIELDS: readonly Field[] = ['core', 'beta', 'developer', 'develop', 'online', 'download']
const P = 'developer.members.permission'

interface Step {
  fields: readonly Field[]
  call: () => Promise<Result<null>>
  success: string
}

export interface PermissionFormProps {
  member: MemberView | null
  members: readonly MemberView[]
  config: MemberConfigView
}

const fromMember = (m: MemberView): PermissionForm => ({
  core: m.core,
  beta: m.betaLogin,
  developer: m.developer,
  ...m.permissions
})

const success = (name: string, on: boolean) => `${P}.success.${name}${on ? 'On' : 'Off'}`

/**
 * 保存顺序与网页端一致：核心成员 → 测试版登录 → 协作开发 → 细分权限，只发有变化的项。
 * 网页端同时改下载与开发权限时会发两次相同的 set_permission，这里合并为一次。
 */
function planSteps(key: string, from: PermissionForm, to: PermissionForm): Step[] {
  const api = developerApi
  const steps: Step[] = []
  if (to.core !== from.core) {
    const call = () => api.setMemberCore(key, to.core)
    steps.push({ fields: ['core'], call, success: success('core', to.core) })
  }
  if (to.beta !== from.beta) {
    const call = () => api.setMemberBeta(key, to.beta)
    steps.push({ fields: ['beta'], call, success: success('beta', to.beta) })
  }
  if (to.developer !== from.developer) {
    const call = () => api.setMemberDeveloper(key, to.developer)
    steps.push({ fields: ['developer'], call, success: success('developer', to.developer) })
  }
  const detail = to.developer && (to.develop !== from.develop || to.online !== from.online)
  if (to.download !== from.download || detail) {
    const permissions = { develop: to.develop, online: to.online, download: to.download }
    const call = () => api.setMemberPermissions(key, permissions)
    steps.push({ fields: ['develop', 'online', 'download'], call, success: `${P}.success.updated` })
  }
  return steps
}

/** 改成“是”时的三种确认：更换核心成员、协作开发权限说明、下载源文件风险；取消则恢复。 */
function useFieldConfirm(form: PermissionForm, props: PermissionFormProps) {
  const { t } = useI18n()
  const dialog = useDialog()

  function ask(title: string, content: string, revert: () => void): void {
    dialog.warning({
      title,
      content,
      closable: false,
      maskClosable: false,
      positiveText: t('developer.members.confirm.ok'),
      negativeText: t('common.cancel'),
      onNegativeClick: revert
    })
  }

  return (field: Field, value: boolean): void => {
    form[field] = value
    if (!value) return
    const current = props.members.find((m) => m.core && m.key !== props.member?.key)
    if (field === 'core' && current) {
      const names = { current: current.nickname, name: props.member?.nickname ?? '' }
      ask(t(`${P}.replaceCoreTitle`), t(`${P}.replaceCore`, names), () => (form.core = false))
    } else if (field === 'developer') {
      ask(t(`${P}.developerTitle`), t(`${P}.developerConfirm`), () => (form.developer = false))
    } else if (field === 'download') {
      ask(t(`${P}.riskTitle`), t(`${P}.risk`), () => (form.download = false))
    }
  }
}

interface SaveDeps {
  form: PermissionForm
  original: Ref<PermissionForm | null>
  props: PermissionFormProps
}

/** 依次发出变化的项；某一步失败就停下，已生效的项计入原值，表单保留其余修改。 */
function useSave({ form, original, props }: SaveDeps, done: () => void) {
  const { t } = useI18n()
  const dialog = useDialog()
  const message = useMessage()
  const { failureText } = useRequest()
  const saving = ref(false)

  function onFailure(step: Step, failure: Failure, from: PermissionForm): void {
    if (failure.code !== 'urs_invalid') {
      const text = failureText(failure)
      if (text) message.error(text)
      return
    }
    for (const field of step.fields) form[field] = from[field]
    dialog.error({
      title: t(`${P}.ursInvalidTitle`),
      content: t(`${P}.ursInvalid`),
      positiveText: t('developer.members.confirm.ok')
    })
  }

  async function execute(): Promise<void> {
    const from = original.value
    if (!props.member || !from) return
    saving.value = true
    try {
      for (const step of planSteps(props.member.key, from, { ...form })) {
        const result = await step.call()
        if (!isOk(result)) return onFailure(step, result, from)
        for (const field of step.fields) from[field] = form[field]
        message.success(t(step.success))
      }
      done()
    } finally {
      saving.value = false
    }
  }

  return { saving, execute }
}

/** 成员权限设置弹窗的表单状态、确认与保存。 */
export function usePermissionForm(props: PermissionFormProps, done: () => void) {
  const { t } = useI18n()
  const dialog = useDialog()
  const form = reactive<PermissionForm>({
    core: false,
    beta: false,
    developer: false,
    develop: false,
    online: false,
    download: false
  })
  const original = ref<PermissionForm | null>(null)

  watch(
    () => props.member,
    (m) => {
      if (!m) return
      original.value = fromMember(m)
      Object.assign(form, original.value)
    },
    { immediate: true }
  )

  const changed = computed(() => FIELDS.filter((f) => original.value?.[f] !== form[f]))
  const showDetail = computed(() => props.config.subPermissionEnabled && form.developer)
  const update = useFieldConfirm(form, props)
  const { saving, execute } = useSave({ form, original, props }, done)
  const yesNo = (v: boolean | undefined) => t(v ? 'developer.members.yes' : 'developer.members.no')

  /** 保存前列出全部变更，确认后才发出。 */
  function save(): void {
    const lines = changed.value.map((f) =>
      t(`${P}.change`, {
        field: t(`${P}.${f}`),
        from: yesNo(original.value?.[f]),
        to: yesNo(form[f])
      })
    )
    dialog.warning({
      title: t(`${P}.saveTitle`),
      content: () =>
        h('div', [
          h('p', t(`${P}.saveConfirm`, { name: props.member?.nickname ?? '' })),
          h(
            'ul',
            lines.map((line) => h('li', line))
          )
        ]),
      positiveText: t(`${P}.save`),
      negativeText: t('common.cancel'),
      onPositiveClick: execute
    })
  }

  return { form, changed, showDetail, saving, update, save }
}
