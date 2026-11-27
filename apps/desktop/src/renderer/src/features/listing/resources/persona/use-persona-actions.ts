import { h, type VNode } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, NTooltip } from 'naive-ui'
import { Info } from 'lucide-vue-next'
import type { PersonaAction, PersonaRow } from '../../../../../../shared/dto/resources'
import { useConfirm } from '../../../../composables/use-confirm'
import { useRequest } from '../../../../composables/use-request'
import { useNotice } from '../row-actions/use-notice'
import { useOnlineFlow } from '../row-actions/use-online-flow'
import { personaApi } from '../resources-api'

type Flow = ReturnType<typeof useOnlineFlow>

interface Handlers {
  t: (key: string) => string
  flow: Flow
  go(name: string, row: PersonaRow): void
  submit(row: PersonaRow): void
  cancelReview(row: PersonaRow): void
  remind(row: PersonaRow): void
  remove(row: PersonaRow): void
  feedback(row: PersonaRow): void
}

const button = (label: string, onClick: () => void, disabled = false) =>
  h(NButton, { size: 'tiny', disabled, onClick }, () => label)

function onlineButton(row: PersonaRow, flow: Flow): VNode {
  const main = button(flow.label(row), () => void flow.start(row))
  const tip = flow.scheduleTip(row)
  if (!tip) return main
  return h('span', { class: 'ops__tip' }, [
    main,
    h(NTooltip, null, { trigger: () => h(Info, { size: 14 }), default: () => tip })
  ])
}

/** 次要动作收进“更多”：查看反馈、删除。 */
function moreMenu(row: PersonaRow, x: Handlers): VNode | null {
  const options = [
    ...(row.feedback ? [{ key: 'feedback', label: x.t('resources.common.feedback') }] : []),
    ...(row.status === 'init' ? [{ key: 'remove', label: x.t('resources.common.remove') }] : [])
  ]
  if (options.length === 0) return null
  const onSelect = (key: string) => (key === 'feedback' ? x.feedback(row) : x.remove(row))
  return h(NDropdown, { options, trigger: 'click', onSelect }, () =>
    button(x.t('resources.common.more'), () => undefined)
  )
}

/** 按状态显示的按钮，与网页端的条件一致（pe-resources.md 三 §4）。 */
function renderActions(row: PersonaRow, x: Handlers): VNode {
  const s = row.status
  const remindLabel = row.remindable ? 'resources.persona.remind' : 'resources.persona.reminded'
  return h('div', { class: 'ops' }, [
    button(x.t('resources.common.view'), () => x.go('listingPersonaDetail', row)),
    s === 'online'
      ? button(x.t('resources.common.update'), () => x.go('listingPersonaEdit', row))
      : null,
    s === 'init'
      ? button(x.t('resources.common.edit'), () => x.go('listingPersonaEdit', row))
      : null,
    s === 'accept' || s === 'appoint_online' ? onlineButton(row, x.flow) : null,
    s === 'init' ? button(x.t('resources.common.submitReview'), () => x.submit(row)) : null,
    s === 'reviewing'
      ? button(x.t('resources.common.cancelReview'), () => x.cancelReview(row))
      : null,
    s === 'reviewing' ? button(x.t(remindLabel), () => x.remind(row), !row.remindable) : null,
    moreMenu(row, x)
  ])
}

/** 列表操作列：审核、上架、催促与删除都先确认再执行。 */
export function usePersonaActions(reload: () => void) {
  const router = useRouter()
  const { t } = useI18n()
  const { run } = useRequest()
  const confirm = useConfirm()
  const notice = useNotice()
  const flow = useOnlineFlow({
    act: (target, appointAt) =>
      appointAt === undefined
        ? personaApi.act(target.id, 'online')
        : personaApi.act(target.id, 'appoint_online', appointAt),
    reload
  })

  async function act(row: PersonaRow, action: PersonaAction, texts: [string, string]) {
    if (!(await confirm({ content: texts[0] }))) return
    const done = await run(() => personaApi.act(row.id, action), texts[1])
    if (done !== undefined) reload()
  }

  async function remove(row: PersonaRow): Promise<void> {
    const content = t('resources.persona.confirm.remove', { name: row.name })
    if (!(await confirm({ content }))) return
    if ((await run(() => personaApi.remove(row.id))) === undefined) return
    notice(t('resources.persona.confirm.removed', { name: row.name }))
    reload()
  }

  const handlers: Handlers = {
    t,
    flow,
    go: (name, row) => void router.push({ name, params: { id: row.id } }),
    submit: (row) =>
      void act(row, 'apply_review', [
        t('resources.persona.confirm.submit', { name: row.name }),
        t('resources.common.reviewSubmitted')
      ]),
    cancelReview: (row) =>
      void act(row, 'cancel_review', [
        t('resources.persona.confirm.cancelReview', { name: row.name }),
        t('resources.common.done')
      ]),
    remind: (row) =>
      void act(row, 'remind', [
        t('resources.persona.confirm.remindConfirm', { name: row.name }),
        t('resources.persona.confirm.remindDone')
      ]),
    remove: (row) => void remove(row),
    feedback: (row) => notice(row.feedback, t('resources.common.feedbackTitle'))
  }

  return { flow, render: (row: PersonaRow) => renderActions(row, handlers) }
}
