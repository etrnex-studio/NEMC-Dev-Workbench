import { describe, expect, it } from 'vitest'
import { isTracebackDetail, levelOf } from './log-level'

describe('日志分级', () => {
  it('带 [Python] 前缀的行按正文判断', () => {
    expect(
      levelOf('[Python] [2026-11-26 04:17:32,319] [ERROR][Engine] get_world_record: None')
    ).toBe('error')
    expect(levelOf("[Python] AttributeError: 'NoneType' object has no attribute 'x'")).toBe('error')
    expect(levelOf('[Python] get_cls success!!!')).toBe('success')
    expect(levelOf('[Python] ecs_framework clear all')).toBe('plain')
  })

  it('Traceback 的后续行', () => {
    expect(isTracebackDetail('[Python]   File "modMain.py", line 3, in <module>')).toBe(true)
    expect(isTracebackDetail('  File "modMain.py", line 3')).toBe(true)
    expect(isTracebackDetail('[Python] LoadWindowsAddonPy: x')).toBe(false)
  })
})
