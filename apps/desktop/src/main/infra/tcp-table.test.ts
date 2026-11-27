import { describe, expect, it } from 'vitest'
import { parseNetstat } from './tcp-table'

const SAMPLE = [
  '',
  '活动连接',
  '',
  '  协议  本地地址          外部地址        状态           PID',
  '  TCP    0.0.0.0:135            0.0.0.0:0              LISTENING       1760',
  '  TCP    127.0.0.1:8086         0.0.0.0:0              LISTENING       4242',
  '  TCP    127.0.0.1:8086         127.0.0.1:51234        ESTABLISHED     4242',
  '  UDP    0.0.0.0:500            *:*                                    3000'
].join('\r\n')

describe('parseNetstat', () => {
  it('reads TCP rows and skips localized headers and UDP rows', () => {
    expect(parseNetstat(SAMPLE)).toEqual([
      { localPort: 135, remote: '0.0.0.0:0', state: 'LISTENING', pid: 1760 },
      { localPort: 8086, remote: '0.0.0.0:0', state: 'LISTENING', pid: 4242 },
      { localPort: 8086, remote: '127.0.0.1:51234', state: 'ESTABLISHED', pid: 4242 }
    ])
  })
})
