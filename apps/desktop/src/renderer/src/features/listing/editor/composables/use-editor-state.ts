import { computed, inject, provide, ref, type ComputedRef, type InjectionKey, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { EditorEnv, EditorForm } from '../model/form'
import type { ProjectLink } from '../model/project-link'
import { validate, type Issue } from '../model/validate'
import { visibility, type Visibility } from '../model/visibility'

/** 编辑页各分区共享的状态：环境、表单、显示条件与校验结果。 */
export interface EditorState {
  readonly env: EditorEnv
  readonly form: EditorForm
  readonly vis: ComputedRef<Visibility>
  readonly issues: ComputedRef<Issue[]>
  /** 第一次保存或提交之后才在字段旁显示错误。 */
  readonly touched: Ref<boolean>
  /** 组件 ID；新建组件在提交审核时保存成功后才有。 */
  readonly itemId: Ref<string | null>
  /** 从项目页进入时的项目；其他情况为 null。 */
  readonly link: ProjectLink | null
  /** 由项目打包上传时得到的 UUID 设置，新建组件关联到项目时交回。 */
  readonly planId: Ref<string | null>
  fieldError(field: string): string | undefined
  /** NFormItem 的校验状态与提示，直接 v-bind。 */
  fieldProps(field: string): { validationStatus?: 'error'; feedback?: string }
}

const KEY: InjectionKey<EditorState> = Symbol('editor-state')

export function provideEditorState(
  env: EditorEnv,
  form: EditorForm,
  link: ProjectLink | null = null
): EditorState {
  const { t } = useI18n()
  const vis = computed(() => visibility(form, env))
  const touched = ref(false)
  const issues = computed(() => validate(form, env, vis.value))
  const state: EditorState = {
    env,
    form,
    vis,
    issues,
    touched,
    itemId: ref(env.item?.itemId ?? null),
    link,
    planId: ref(null),
    fieldError(field) {
      if (!touched.value) return undefined
      const found = issues.value.find((i) => i.field === field)
      return found ? t(found.key, found.params ?? {}) : undefined
    },
    fieldProps(field) {
      const error = state.fieldError(field)
      return error ? { validationStatus: 'error', feedback: error } : {}
    }
  }
  provide(KEY, state)
  return state
}

export function useEditorState(): EditorState {
  const state = inject(KEY)
  if (!state) throw new Error('编辑页状态未提供')
  return state
}
