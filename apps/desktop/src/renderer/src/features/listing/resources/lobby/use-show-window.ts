import { computed, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMessage } from 'naive-ui'
import type { Result } from '@workbench/shared'
import type { GoodsGroup, GoodsRow } from '../../../../../../shared/dto/resources'
import { useLoader, useRequest } from '../../../../composables/use-request'
import { formatDateTimeMin } from '../../../../lib/date-format'
import { useConfirm } from '../../../../composables/use-confirm'
import { lobbyApi } from '../resources-api'
import { isGift } from './goods-labels'

/** 橱窗商品：按分类筛选、调整同组排序。 */
export function useShowWindow(lobbyId: () => string, groups: () => readonly GoodsGroup[]) {
  const window = useLoader(() => lobbyApi.showWindow(lobbyId()))
  const goods = ref<GoodsRow[]>([]) as Ref<GoodsRow[]>
  const groupId = ref<string | null>(null)
  const checked = ref<string[]>([])

  watch(window.data, (data) => {
    goods.value = [...(data?.goods ?? [])]
    checked.value = []
  })
  watch(
    groups,
    (list) => {
      if (!list.some((g) => g.id === groupId.value)) groupId.value = list[0]?.id ?? null
    },
    { immediate: true }
  )

  const visible = computed(() =>
    goods.value.filter((g) => g.groupId === groupId.value).sort((a, b) => a.order - b.order)
  )
  const appointAt = computed(() => window.data.value?.appointOnlineAt ?? null)

  /** 改到第 position 位，同组其他商品顺延。 */
  function move(row: GoodsRow, position: number): void {
    const list = visible.value.filter((g) => g.id !== row.id)
    list.splice(position - 1, 0, row)
    const orders = new Map(list.map((g, i) => [g.id, i + 1]))
    goods.value = goods.value.map((g) => ({ ...g, order: orders.get(g.id) ?? g.order }))
  }

  return { window, goods, groupId, checked, visible, appointAt, move }
}

type ShowWindowState = ReturnType<typeof useShowWindow>

/** 橱窗动作：保存、上架或定时、取消定时、批量下架；成功后重新读取橱窗。 */
export function useShowWindowActions(lobbyId: () => string, state: ShowWindowState) {
  const { t } = useI18n()
  const message = useMessage()
  const { run } = useRequest()
  const confirm = useConfirm()
  const busy = ref(false)

  async function call(fn: () => Promise<Result<null>>, ok: string): Promise<boolean> {
    busy.value = true
    try {
      const done = await run(fn, ok)
      if (done !== undefined) void state.window.load()
      return done !== undefined
    } finally {
      busy.value = false
    }
  }

  /** 橱窗的编辑包含全部商品（不只当前分类）；有未分类商品时不提交。 */
  function edits() {
    if (state.goods.value.some((g) => !g.groupId)) {
      message.warning(t('resources.lobby.show.unclassified'))
      return null
    }
    return state.goods.value.map((g) => ({ goodsId: g.id, groupId: g.groupId, order: g.order }))
  }

  async function save(): Promise<void> {
    const list = edits()
    if (list)
      await call(() => lobbyApi.saveWindow(lobbyId(), list, false), t('resources.common.saved'))
  }

  /** at 为 null 时现在上架（提交橱窗），否则定时提交。 */
  async function publish(at: number | null): Promise<boolean> {
    if (at !== null)
      return call(() => lobbyApi.scheduleWindow(lobbyId(), at), t('resources.common.scheduleDone'))
    const list = edits()
    if (!list || !(await confirm({ content: t('resources.lobby.show.submitConfirm') })))
      return false
    return call(() => lobbyApi.saveWindow(lobbyId(), list, true), t('resources.common.onlineDone'))
  }

  async function cancelSchedule(): Promise<void> {
    const time = formatDateTimeMin(state.appointAt.value)
    const body = t('resources.common.cancelScheduleBody', { time })
    if (!(await confirm({ content: body, title: t('resources.common.cancelScheduleTitle') })))
      return
    await call(() => lobbyApi.scheduleWindow(lobbyId(), null), t('resources.common.done'))
  }

  async function offline(): Promise<void> {
    const selected = state.goods.value.filter((g) => state.checked.value.includes(g.id))
    if (selected.length === 0) return void message.warning(t('resources.lobby.batch.needSelect'))
    const gifts = selected.filter(isGift).map((g) => g.name)
    if (gifts.length)
      return void message.error(t('resources.lobby.batch.giftOffline', { name: gifts.join('、') }))
    const names = t('resources.lobby.batch.item', { name: selected.map((g) => g.name).join('、') })
    if (!(await confirm({ content: names, title: t('resources.lobby.batch.title') }))) return
    const ids = selected.map((g) => g.id)
    await call(() => lobbyApi.act(lobbyId(), 'offline', ids), t('resources.common.done'))
  }

  return { busy, save, publish, cancelSchedule, offline }
}
