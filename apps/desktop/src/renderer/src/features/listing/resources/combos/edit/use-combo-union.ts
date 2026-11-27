import { ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { ComboOwnerAction, ComboPeItem } from '../../../../../../../shared/dto/resources'
import { useRequest } from '../../../../../composables/use-request'
import { useConfirm } from '../../../../../composables/use-confirm'
import { comboApi } from '../../resources-api'
import type { FormItem } from './combo-form'
import type { ComboEdit } from './use-combo-edit'

async function withBusy(busy: Ref<boolean>, task: () => Promise<unknown>): Promise<void> {
  busy.value = true
  try {
    await task()
  } finally {
    busy.value = false
  }
}

/** 合作整合包的流程动作（docs/internal/platform/features/pe-resources.md 一 §5）；每一步都先确认。 */
export function useComboUnion(edit: ComboEdit) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const busy = ref(false)
  const done = t('resources.common.done')

  /** 确认后执行，成功时重新读取详情。 */
  async function step(text: string, call: (id: string) => Promise<unknown>): Promise<void> {
    const id = edit.id.value
    if (!id || !(await confirm({ content: text }))) return
    await withBusy(busy, async () => {
      if ((await call(id)) !== undefined) await edit.load()
    })
  }

  const owner = (action: ComboOwnerAction, text: string) =>
    step(text, async (id) => {
      // 锁定添加前先保存（不返回）
      if (action === 'lock_edit' && !(await edit.persist())) return undefined
      return run(() => comboApi.ownerUnion(id, action), done)
    })

  const action = (key: string) =>
    t('resources.combo.union.actionConfirm', { action: t(`resources.combo.union.${key}`) })

  async function copy(): Promise<void> {
    const union = edit.union.value
    if (!union) return
    if (union.shareTokenExpireAt !== null && union.shareTokenExpireAt < Date.now())
      return void message.warning(t('resources.combo.union.expired'))
    await navigator.clipboard.writeText(union.inviteLink)
    message.success(t('resources.combo.union.copied'))
  }

  return {
    busy,
    lock: () => owner('lock_edit', action('lock')),
    open: () => owner('open_edit', t('resources.combo.union.openConfirm')),
    finalConfirm: () => owner('final_confirm', t('resources.combo.union.finalConfirmText')),
    partnerConfirm: () =>
      step(action('partnerConfirm'), (id) =>
        run(() => comboApi.confirmUnion(id, edit.token.value), done)
      ),
    toUnion: () =>
      step(t('resources.combo.edit.toUnionConfirm'), (id) => run(() => comboApi.toUnion(id), done)),
    refresh: () =>
      step(t('resources.combo.union.refreshConfirm'), (id) =>
        run(() => comboApi.refreshLink(id), t('resources.combo.union.refreshed'))
      ),
    copy
  }
}

/** 资源的增删：参与者立即生效，发起者与普通整合包只改表单、保存后生效。 */
export function useComboItems(edit: ComboEdit) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()

  async function addItems(items: readonly ComboPeItem[]): Promise<boolean> {
    const id = edit.id.value
    if (!edit.partner.value || !id) {
      edit.addLocal(items)
      return true
    }
    const add = items.map((i) => i.id)
    edit.markMine(add)
    const result = await run(() => comboApi.partnerItems(id, { token: edit.token.value, add }))
    if (result === undefined) return false
    await edit.load()
    return true
  }

  // 参与者只能立即取消自己在工作台添加的资源；平台返回的行不读取开发者 ID，其余到网页端操作
  async function unlink(item: FormItem): Promise<void> {
    const id = edit.id.value
    if (!edit.partner.value || !id) {
      edit.form.items = edit.form.items.filter((i) => i.id !== item.id)
      return void message.info(t('resources.combo.items.unlinkedLocal'))
    }
    if (!item.mine) return void message.warning(t('resources.common.webOnly'))
    const remove = [item.id]
    const result = await run(() => comboApi.partnerItems(id, { token: edit.token.value, remove }))
    if (result !== undefined) await edit.load()
  }

  return { addItems, unlink }
}
