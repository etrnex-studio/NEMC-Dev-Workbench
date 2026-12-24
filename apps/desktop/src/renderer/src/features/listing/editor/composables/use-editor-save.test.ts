import { describe, expect, it } from 'vitest'
import { decideUnchangedAction } from './use-editor-save'

describe('decideUnchangedAction', () => {
  it('待提交审核 (init) 组件未改动时点击提交审核应直接跳过保存并进入提审', () => {
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'new',
        existingItem: true,
        status: 'init',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('skip_save_submit')
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'legacy',
        existingItem: true,
        status: 'init',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('skip_save_submit')
  })

  it('仅保存草稿无改动时在新版编辑页继续拦截；已上架或未通过组件未改动点提审同样拦截', () => {
    expect(
      decideUnchangedAction({
        kind: 'save',
        variant: 'new',
        existingItem: true,
        status: 'init',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('block_no_change')
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'new',
        existingItem: true,
        status: 'online',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('block_no_change')
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'new',
        existingItem: true,
        status: 'reject',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('block_no_change')
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'new',
        existingItem: true,
        status: 'reviewing',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('block_no_change')
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'new',
        existingItem: true,
        status: 'accept',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('block_no_change')
    expect(
      decideUnchangedAction({
        kind: 'save',
        variant: 'legacy',
        existingItem: true,
        status: 'init',
        savedInSession: false,
        unchanged: true
      })
    ).toBe('proceed')
  })

  it('当前编辑会话已保存后再次点提交审核直接进入提审，有修改或新建组件照常走保存', () => {
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'new',
        existingItem: true,
        status: 'online',
        savedInSession: true,
        unchanged: true
      })
    ).toBe('skip_save_submit')
    expect(
      decideUnchangedAction({
        kind: 'submit',
        variant: 'new',
        existingItem: false,
        status: null,
        savedInSession: false,
        unchanged: true
      })
    ).toBe('proceed')
    expect(
      decideUnchangedAction({
        kind: 'save',
        variant: 'new',
        existingItem: true,
        status: 'init',
        savedInSession: false,
        unchanged: false
      })
    ).toBe('proceed')
  })
})
