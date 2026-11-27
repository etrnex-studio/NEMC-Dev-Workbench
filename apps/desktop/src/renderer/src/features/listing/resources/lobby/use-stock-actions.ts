import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { Result } from '@workbench/shared'
import type { GoodsAction, GoodsRow } from '../../../../../../shared/dto/resources'
import { useRequest } from '../../../../composables/use-request'
import { useConfirm } from '../../../../composables/use-confirm'
import { lobbyApi } from '../resources-api'
import { isGift } from './goods-labels'

interface StockOptions {
  lobbyId(): string
  rows(): readonly GoodsRow[]
  reload(): void
}

/** 库存商品的单项与批量动作：先确认，成功后重新读取库存。 */
export function useStockActions(options: StockOptions) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const checked = ref<string[]>([])
  const busy = ref(false)

  async function call(fn: () => Promise<Result<null>>): Promise<boolean> {
    busy.value = true
    try {
      const done = await run(fn, t('resources.common.done'))
      if (done !== undefined) options.reload()
      return done !== undefined
    } finally {
      busy.value = false
    }
  }

  async function act(row: GoodsRow, action: GoodsAction): Promise<void> {
    if (action === 'offline' && isGift(row))
      return void message.error(t('resources.lobby.batch.giftOffline', { name: row.name }))
    if (!(await confirm({ content: t(`resources.lobby.confirm.${action}`, { name: row.name }) })))
      return
    await call(() => lobbyApi.act(options.lobbyId(), action, [row.id]))
  }

  function selected(): GoodsRow[] | null {
    const rows = options.rows().filter((g) => checked.value.includes(g.id))
    if (rows.length === 0) message.warning(t('resources.lobby.batch.needSelect'))
    return rows.length ? rows : null
  }

  const itemList = (rows: readonly GoodsRow[]) =>
    t('resources.lobby.batch.item', { name: rows.map((g) => g.name).join('、') })

  async function toWindow(): Promise<void> {
    const rows = selected()
    if (
      !rows ||
      !(await confirm({ content: itemList(rows), title: t('resources.lobby.batch.title') }))
    )
      return
    const ids = rows.map((g) => g.id)
    if (await call(() => lobbyApi.act(options.lobbyId(), 'online', ids))) checked.value = []
  }

  async function remove(): Promise<void> {
    const rows = selected()
    if (!rows) return
    const gifts = rows.filter(isGift).map((g) => g.name)
    if (gifts.length)
      return void message.error(t('resources.lobby.batch.giftRemove', { name: gifts.join('、') }))
    const body = `${itemList(rows)}。${t('resources.lobby.batch.removeWarning')}`
    if (!(await confirm({ content: body, title: t('resources.lobby.batch.title') }))) return
    const ids = rows.map((g) => g.id)
    if (!(await call(() => lobbyApi.remove(options.lobbyId(), ids)))) return
    checked.value = []
    // 已上架的商品平台不会删除
    if (rows.every((g) => g.status === 'online'))
      message.warning(t('resources.lobby.batch.onlineCannotRemove'))
  }

  return { checked, busy, act, toWindow, remove }
}
