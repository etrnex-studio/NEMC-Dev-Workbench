import { describe, expect, it } from 'vitest'
import type { SettlementAccount, SettlementCell } from '../../../../../shared/dto/income'
import {
  availableTip,
  mainActionOf,
  needsInvoice,
  penaltyTip,
  settlementSteps,
  showsFailReasonBelow,
  showsMainAction,
  showsWhitelistEntry
} from './settlement-rules'

const base: SettlementCell = {
  id: 'a',
  appliedAt: '',
  income: 1520,
  availableIncome: 2310.5,
  availableDetail: [
    { month: '202609', income: 790.5 },
    { month: '202610', income: 1520 }
  ],
  totalDiamond: 260000,
  refunds: [],
  incentiveIncome: 50,
  penaltyPaid: null,
  penaltyTotal: null,
  penalties: [],
  playPlanIncome: null,
  usageCost: null,
  tax: 120,
  status: 'init',
  failReason: '',
  expressId: '',
  settleStep: 0,
  invoiceMethod: 'individual_owned',
  developerShare: 1470,
  exchangeRate: 0.01
}
const cell = (patch: Partial<SettlementCell>): SettlementCell => ({ ...base, ...patch })
const normal: SettlementAccount = {
  agreementRequired: false,
  whitelisted: false,
  oversea: false,
  infoReview: 'none'
}
const whitelisted = { ...normal, whitelisted: true }

describe('主按钮', () => {
  it('文字：重新申请结算优先，其次开始结算、重新结算、提交快递单号', () => {
    expect(mainActionOf(cell({}))).toBe('start')
    expect(mainActionOf(cell({ status: 'fail' }))).toBe('retry')
    expect(
      mainActionOf(cell({ status: 'fail', settleStep: 5, invoiceMethod: 'individual_withhold' }))
    ).toBe('reapply')
    expect(mainActionOf(cell({ status: 'applying' }))).toBe('express')
    expect(mainActionOf(cell({ status: 'applying', expressId: 'SF12345678' }))).toBeNull()
    expect(mainActionOf(cell({ status: 'pay_success' }))).toBeNull()
  })

  it('显示条件：状态与发票方式，并且满 1000 元或在白名单', () => {
    expect(showsMainAction(cell({}), normal)).toBe(true)
    expect(showsMainAction(cell({ availableIncome: 999.99 }), normal)).toBe(false)
    expect(showsMainAction(cell({ availableIncome: 320 }), whitelisted)).toBe(true)
    expect(showsMainAction(cell({ availableIncome: null }), normal)).toBe(false)
    expect(showsMainAction(cell({ status: 'applying' }), normal)).toBe(true)
    const withhold = { invoiceMethod: 'individual_withhold' as const }
    expect(showsMainAction(cell({ status: 'applying', ...withhold }), normal)).toBe(false)
    expect(showsMainAction(cell({ status: 'pay_fail', settleStep: 5, ...withhold }), normal)).toBe(
      true
    )
    expect(showsMainAction(cell({ status: 'pay_success', settleStep: 4 }), normal)).toBe(false)
  })

  it('开始结算需要发票，代扣代缴与重新结算不需要', () => {
    expect(needsInvoice(cell({}))).toBe(true)
    expect(needsInvoice(cell({ invoiceMethod: 'individual_withhold' }))).toBe(false)
    expect(needsInvoice(cell({ status: 'fail' }))).toBe(false)
  })
})

describe('提示内容', () => {
  it('白名单且可结算金额不大于 0 时显示限时开放提现入口', () => {
    expect(showsWhitelistEntry(cell({ availableIncome: 0 }), whitelisted)).toBe(true)
    expect(showsWhitelistEntry(cell({ availableIncome: null }), whitelisted)).toBe(true)
    expect(showsWhitelistEntry(cell({ availableIncome: 5 }), whitelisted)).toBe(false)
    expect(showsWhitelistEntry(cell({ availableIncome: 0 }), normal)).toBe(false)
  })

  it('累计可结算：不足 1000 元提示，否则倒序列出各月', () => {
    expect(availableTip(cell({ availableIncome: 320 }))).toEqual([
      { key: 'income.settle.tips.notEnough', params: { min: 1000 } }
    ])
    expect(availableTip(cell({})).map((l) => l.params?.['month'])).toEqual(['2026-10', '2026-09'])
  })

  it('罚款：应扣、实扣、待扣与倒序明细', () => {
    const lines = penaltyTip(
      cell({
        penaltyTotal: 50,
        penaltyPaid: 35.5,
        penalties: [
          { itemId: '1', amount: 30 },
          { itemId: '2', amount: 20 }
        ]
      })
    )
    expect(lines.map((l) => l.key.split('.').pop())).toEqual([
      'penaltyTotal',
      'penaltyPaid',
      'penaltyDue',
      'penaltyDetail',
      'penaltyLine',
      'penaltyLine'
    ])
    expect(lines[2]?.params?.['n']).toBe('14.50')
    expect(lines[4]?.params?.['id']).toBe('2')
  })
})

describe('结算进度', () => {
  it('0–4 为已完成步数，5、6 为第 4 步失败', () => {
    expect(settlementSteps(0)).toEqual({ current: 1, status: 'process', failed: '' })
    expect(settlementSteps(2)).toEqual({ current: 3, status: 'process', failed: '' })
    expect(settlementSteps(4)).toEqual({ current: 4, status: 'finish', failed: '' })
    expect(settlementSteps(5)).toEqual({ current: 4, status: 'error', failed: 'payFail' })
    expect(settlementSteps(6)).toEqual({ current: 4, status: 'error', failed: 'reviewFail' })
  })

  it('失败原因在第 3 步或第 4 步失败时显示在下方', () => {
    expect(showsFailReasonBelow(3, '原因')).toBe(true)
    expect(showsFailReasonBelow(6, '原因')).toBe(true)
    expect(showsFailReasonBelow(2, '原因')).toBe(false)
    expect(showsFailReasonBelow(5, '')).toBe(false)
  })
})
