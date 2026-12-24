import { describe, expect, it } from 'vitest'
import { classifyLocalDevPackTrack, resolveDevPackPendingUpdates } from './devpacks-updates'
import type { DevPackChannelsView } from './dto/devpacks'

function sampleChannels(input: {
  stable: string | null
  beta?: string | null
  betaVersions?: string[]
}): DevPackChannelsView {
  const mk = (version: string, track: 'stable' | 'beta', rec: string | null) => ({
    version,
    track,
    activeChannels: [],
    size: 5_000_000_000,
    available: true,
    isRecommended: version === rec
  })
  const betaList = input.betaVersions ?? (input.beta ? [input.beta] : [])
  return {
    fetchedAt: 1000,
    updatedAt: '2026-12-24T00:00:00Z',
    stale: false,
    source: 'channels',
    tracks: {
      stable: {
        track: 'stable',
        recommendedVersion: input.stable,
        previousVersion: null,
        versions: input.stable ? [mk(input.stable, 'stable', input.stable)] : []
      },
      beta: {
        track: 'beta',
        recommendedVersion: input.beta ?? null,
        previousVersion: null,
        versions: betaList.map((v) => mk(v, 'beta', input.beta ?? null))
      }
    }
  }
}

describe('resolveDevPackPendingUpdates', () => {
  it('本机仅安装更高版本 Beta (3.11) 时，不再把低版本正式版 (3.10) 当作反向更新提醒', () => {
    const channels = sampleChannels({
      stable: '3.10.0.497243',
      beta: '3.11.0.499929'
    })
    expect(classifyLocalDevPackTrack('3.11.0.499929', channels, '3.10.0.497243')).toBe('beta')

    expect(
      resolveDevPackPendingUpdates({
        versions: [{ version: '3.11.0.499929', status: 'ok' }],
        officialLatest: '3.10.0.497243',
        channels,
        betaCheck: true
      })
    ).toEqual([])
  })

  it('同时装有旧正式版 (3.10.0.467018) 与高版本 Beta (3.11.0.499929) 时，正式版对比左端取旧正式版且标注不覆盖默认', () => {
    const channels = sampleChannels({
      stable: '3.10.0.497243',
      beta: '3.11.0.500100',
      betaVersions: ['3.11.0.500100', '3.11.0.499929']
    })
    expect(
      resolveDevPackPendingUpdates({
        versions: [
          { version: '3.11.0.499929', status: 'ok' },
          { version: '3.10.0.467018', status: 'ok' }
        ],
        officialLatest: '3.10.0.497243',
        channels,
        betaCheck: true
      })
    ).toEqual([
      {
        track: 'stable',
        version: '3.10.0.497243',
        fromVersion: '3.10.0.467018',
        willBecomeDefault: false
      },
      {
        track: 'beta',
        version: '3.11.0.500100',
        fromVersion: '3.11.0.499929',
        willBecomeDefault: true
      }
    ])
  })

  it('关闭 betaCheck 时抑制 Beta 提醒；Beta 落后于或等于正式版时不提醒', () => {
    const channels = sampleChannels({
      stable: '3.10.0.497243',
      beta: '3.11.0.499929'
    })
    expect(
      resolveDevPackPendingUpdates({
        versions: [{ version: '3.10.0.497243', status: 'ok' }],
        officialLatest: '3.10.0.497243',
        channels,
        betaCheck: false
      })
    ).toEqual([])

    const outdatedBeta = sampleChannels({
      stable: '3.10.0.497243',
      beta: '3.10.0.490000'
    })
    expect(
      resolveDevPackPendingUpdates({
        versions: [{ version: '3.10.0.467018', status: 'ok' }],
        officialLatest: '3.10.0.497243',
        channels: outdatedBeta,
        betaCheck: true
      })
    ).toEqual([
      {
        track: 'stable',
        version: '3.10.0.497243',
        fromVersion: '3.10.0.467018',
        willBecomeDefault: true
      }
    ])
  })
})
