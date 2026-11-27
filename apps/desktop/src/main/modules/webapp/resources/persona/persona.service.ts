import type { NemcClient } from '@workbench/nemc-api'
import { isOk, mapOk, type Result } from '@workbench/shared'
import type {
  PersonaDetailView,
  PersonaFormInput,
  PersonaSaved
} from '../../../../../shared/dto/resources'
import { safeImageUrl } from '../../../../infra/image-url'
import { checkFormRichHtml } from '../../../../infra/rich-html'
import { cleanRichHtml } from '../../../../infra/rich-html-clean'
import type { WebappContext } from '../../webapp.context'

type PersonaInput = Parameters<NemcClient['resources']['persona']['save']>[1]

function toPersonaInput(form: PersonaFormInput): Result<PersonaInput> {
  return mapOk(checkFormRichHtml(form.descriptionHtml), (descriptionHtml) => ({
    ...form,
    descriptionHtml
  }))
}

export interface PersonaPageService {
  /** 图标只保留可以显示的地址，介绍按白名单清洗。 */
  detail(id: string): Promise<Result<PersonaDetailView>>
  /** 介绍按编辑器白名单校验后保存；id 为 null 表示新建。 */
  save(id: string | null, form: PersonaFormInput): Promise<Result<PersonaSaved>>
}

export function createPersonaPageService({ gate }: WebappContext): PersonaPageService {
  return {
    detail: async (id) =>
      mapOk(await gate.read((c) => c.resources.persona.detail(id)), (detail) => ({
        ...detail,
        iconUrl: safeImageUrl(detail.iconUrl),
        descriptionHtml: cleanRichHtml(detail.descriptionHtml)
      })),
    save: (id, form) => {
      const persona = toPersonaInput(form)
      if (!isOk(persona)) return Promise.resolve(persona)
      return gate.write('postPersonaSuit', (c) => c.resources.persona.save(id, persona.value))
    }
  }
}
