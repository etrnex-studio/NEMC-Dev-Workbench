import { fail, ok } from '@workbench/shared'
import { describe, expect, it } from 'vitest'
import { writeOutcome } from './write-log'

describe('写操作日志', () => {
  it('成功时只有端点名与结果', () => {
    expect(writeOutcome('readMail', ok(1), true)).toBe('写操作 readMail：ok（演示）')
  })

  it('失败时附上错误码与说明，便于判断出错的阶段', () => {
    const failure = fail('unknown', '上传结果无法解析，文件可能已上传（HTTP 403，text/html）', {
      code: 'upload_unparsable'
    })
    expect(writeOutcome('getFilepick', failure, false)).toBe(
      '写操作 getFilepick：unknown upload_unparsable 上传结果无法解析，文件可能已上传（HTTP 403，text/html）'
    )
  })
})
