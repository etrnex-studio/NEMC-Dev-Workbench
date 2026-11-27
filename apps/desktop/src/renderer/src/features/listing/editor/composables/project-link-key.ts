import { inject, type InjectionKey } from 'vue'
import type { useProjectLink } from './use-project-link'

/** 编辑页各分区取用“从项目打包上传”等操作。 */
export const PROJECT_LINK: InjectionKey<ReturnType<typeof useProjectLink>> = Symbol('project-link')

export const useLinkedProject = () => inject(PROJECT_LINK, null)
