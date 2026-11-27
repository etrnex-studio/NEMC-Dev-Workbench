import { fail, isOk, mapOk, type Result } from '@workbench/shared'
import type {
  AnalyticsDayRow,
  AnalyticsExportRequest,
  AnalyticsMonthRow,
  AnalyticsRefundRow,
  AnalyticsSummaryRow,
  AnalyticsTab
} from '../../../../shared/dto/analytics'
import { aggregateSummary } from './analytics.service'
import type { WebappContext } from '../webapp.context'

type Cell = string | number
type Column<T> = readonly [header: string, read: (row: T) => Cell]

const percent = (v: number): string => `${(v * 100).toFixed(2)}%`

const DAY_HEAD: readonly Column<AnalyticsDayRow>[] = [
  ['日期', (r) => r.date],
  ['资源ID', (r) => r.itemId],
  ['资源名称', (r) => r.itemName],
  ['上传时间', (r) => r.uploadTime]
]

const TRACK: Readonly<Record<AnalyticsTab, readonly Column<AnalyticsDayRow>[]>> = {
  pe: [
    ...DAY_HEAD,
    ['新增购买', (r) => r.values.buys],
    ['销售总量', (r) => r.values.downloads],
    ['收益', (r) => r.values.diamonds],
    ['绿宝石', (r) => r.values.points],
    ['日活', (r) => r.values.dau],
    ['玩家平均游戏时长(分钟)', (r) => r.values.playtime],
    ['退款率', (r) => percent(r.values.refundRate)],
    ['组件涨粉', (r) => r.values.follows]
  ],
  adv: [
    ...DAY_HEAD,
    ['新增购买', (r) => r.values.buys],
    ['开始时间', (r) => r.advStart],
    ['结束时间', (r) => r.advEnd],
    ['展示次数', (r) => r.values.shows]
  ],
  lobby: [
    ['日期', (r) => r.date],
    ['商品ID', (r) => r.itemId],
    ['商品名称', (r) => r.itemName],
    ['新增购买', (r) => r.values.buys],
    ['收益', (r) => r.values.diamonds]
  ],
  dape: [
    ['日期', (r) => r.date],
    ['开发者账号ID', (r) => r.itemId],
    ['昵称', (r) => r.itemName],
    ['账号粉丝数', (r) => r.values.fans]
  ]
}

const WISHLIST: readonly Column<AnalyticsDayRow>[] = [
  ...DAY_HEAD.filter(([h]) => h !== '上传时间'),
  ['愿望单增量', (r) => r.values.wishlistAdds],
  ['愿望单移除', (r) => r.values.wishlistRemoves],
  ['愿望单转化', (r) => r.values.wishlistPurchases],
  ['愿望单赠送', (r) => r.values.wishlistGifts]
]

const itemColumns = (diamond: boolean): readonly Column<AnalyticsDayRow>[] => [
  ...DAY_HEAD,
  ['新增购买', (r) => r.values.buys],
  ...(diamond ? [['收益', (r: AnalyticsDayRow) => r.values.diamonds] as const] : []),
  ['日活', (r) => r.values.dau],
  ['模组涨粉', (r) => r.values.follows],
  ['玩家平均游戏时长(分钟)', (r) => r.values.playtime],
  ['退款率', (r) => percent(r.values.refundRate)]
]

const REFUNDS: readonly Column<AnalyticsRefundRow>[] = [
  ['日期', (r) => r.date],
  ['资源ID', (r) => r.itemId],
  ['资源名称', (r) => r.itemName],
  ['上传时间', (r) => r.uploadTime],
  ['当天退款数', (r) => r.refunds],
  ['退款原因', (r) => r.reason],
  ['该原因退款数量', (r) => r.reasonCount],
  ['退款原因当天占比', (r) => percent(r.reasonRate)]
]

const summaryColumns = (dates: string): readonly Column<AnalyticsSummaryRow>[] => [
  ['日期', () => dates],
  ['资源ID', (r) => r.itemId],
  ['资源名称', (r) => r.itemName],
  ['上传时间', (r) => r.uploadTime],
  ['新增购买', (r) => r.buys],
  ['销售总量', (r) => r.downloads],
  ['收益', (r) => r.diamonds],
  ['绿宝石', (r) => r.points]
]

// 单次曝光收益为 0 表示当月收益尚未计算
const advIncome = (r: AnalyticsMonthRow, v: number): Cell => (r.advCpm === 0 ? '暂未计算收益' : v)

const MONTHS: Partial<Record<AnalyticsTab, readonly Column<AnalyticsMonthRow>[]>> = {
  pe: [
    ['月份', (r) => r.month],
    ['资源ID', (r) => r.itemId],
    ['资源名称', (r) => r.itemName],
    ['上传时间', (r) => r.uploadTime],
    ['钻石流水', (r) => r.totalDiamonds],
    ['可分成流水', (r) => r.sharableFlow],
    ['开发者分成', (r) => r.developerShare],
    ['销售总量', (r) => r.downloads],
    ['日均活跃', (r) => r.avgDau],
    ['日均新增购买', (r) => r.avgDayBuys],
    ['月活跃人数', (r) => r.mau]
  ],
  adv: [
    ['月份', (r) => r.month],
    ['资源ID', (r) => r.itemId],
    ['资源名称', (r) => r.itemName],
    ['开始时间', (r) => r.advStart.slice(0, 10)],
    ['结束时间', (r) => r.advEnd.slice(0, 10)],
    ['新增购买', (r) => r.buys],
    ['展示数', (r) => r.shows],
    ['单次曝光收益', (r) => advIncome(r, r.advCpm)],
    ['当月广告收益', (r) => advIncome(r, r.advIncome)]
  ],
  lobby: [
    ['月份', (r) => r.month],
    ['商品ID', (r) => r.itemId],
    ['商品名称', (r) => r.itemName],
    ['日均新增购买', (r) => r.avgDayBuys]
  ]
}

// Excel 靠 BOM 识别 UTF-8
const BOM = String.fromCharCode(0xfeff)

const cell = (value: Cell): string => {
  const s = String(value)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** UTF-8 带 BOM、中文表头，列与界面上的表格一致。 */
export function toCsv<T>(columns: readonly Column<T>[], rows: readonly T[]): Uint8Array {
  const lines = [columns.map(([h]) => cell(h)).join(',')]
  for (const row of rows) lines.push(columns.map(([, read]) => cell(read(row))).join(','))
  return new TextEncoder().encode(`${BOM}${lines.join('\n')}\n`)
}

interface CsvFile {
  readonly name: string
  readonly bytes: Uint8Array
}

const csvFile =
  <T>(name: string, columns: readonly Column<T>[]) =>
  (rows: readonly T[]): CsvFile => ({
    name: `${name}.csv`,
    bytes: toCsv(columns, rows)
  })

async function buildCsv(
  { gate }: WebappContext,
  req: AnalyticsExportRequest
): Promise<Result<CsvFile>> {
  const span = `${req.range.from}_${req.range.to}`
  switch (req.page) {
    case 'track':
      return mapOk(
        await gate.read((c) => c.analytics.days(req.tab, req)),
        csvFile(`数据跟踪_${span}`, TRACK[req.tab])
      )
    case 'wishlist':
      return mapOk(
        await gate.read((c) => c.analytics.wishlist(req)),
        csvFile(`愿望单_${span}`, WISHLIST)
      )
    case 'refunds':
      return mapOk(
        await gate.read((c) => c.analytics.refunds(req)),
        csvFile(`退款分析_${span}`, REFUNDS)
      )
    case 'summary': {
      const columns = summaryColumns(`${req.range.from}至${req.range.to}`)
      const rows = await gate.read((c) => c.analytics.summary(req.range))
      return mapOk(mapOk(rows, aggregateSummary), csvFile(`数据汇总_${span}`, columns))
    }
    case 'months': {
      const columns = MONTHS[req.tab]
      if (!columns) return fail('invalid', '该类别没有月度周期汇总')
      const rows = await gate.read((c) => c.analytics.months(req.tab, req))
      return mapOk(rows, csvFile(`月度周期汇总_${span}`, columns))
    }
    case 'item': {
      const rows = await gate.read((c) => c.analytics.itemDays(req.itemId, req.range))
      const own = mapOk(rows, (list) => list.filter((r) => r.itemId !== 'avg'))
      return mapOk(own, csvFile(`单组件数据_${req.itemId}_${span}`, itemColumns(req.diamond)))
    }
  }
}

/** 导出：按同样的条件重新取数，生成 CSV 后弹出保存对话框。 */
export async function exportAnalytics(
  ctx: WebappContext,
  req: AnalyticsExportRequest
): Promise<Result<{ path: string }>> {
  const file = await buildCsv(ctx, req)
  return isOk(file) ? ctx.deps.dialogs.save(file.value.name, file.value.bytes) : file
}
