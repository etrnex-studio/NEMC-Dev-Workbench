import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ok } from '@workbench/shared'
import { useBadgesStore } from '../../../stores/badges.store'
import { useHome } from './use-home'

vi.mock('vue-i18n', () => ({
  useI18n: () => ({ t: (key: string) => key })
}))
vi.mock('../../../composables/use-request', () => ({
  useLoader: () => ({
    data: ref(null),
    loading: ref(false),
    failed: ref(false),
    load: vi.fn(async () => undefined),
    reset: vi.fn()
  })
}))
vi.mock('../../../ipc/invoke', () => ({
  invoke: vi.fn(async () => ok(null))
}))
vi.mock('../../../ipc/client', () => ({
  subscribe: () => () => undefined
}))
vi.mock('../home-api', () => ({
  homeApi: {
    square: vi.fn(async () => ok(null)),
    news: vi.fn(async () => ok(null)),
    daySums: vi.fn(async () => ok([])),
    counts: vi.fn(async () => ok(null)),
    recent: vi.fn(async () => ok(null))
  }
}))

describe('useHome 待处理跳转', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('信用分、作品活动与愿望单待处理项均携带对应子标签查询参数', () => {
    const badges = useBadgesStore()
    badges.badges = {
      unreadMail: 2,
      creditPoint: true,
      reviewActivity: true,
      wishlistAnalysis: true
    }
    const { todos } = useHome()
    expect(todos.value.map((item) => ({ key: item.key, to: item.to }))).toEqual([
      { key: 'mail', to: { name: 'messages' } },
      { key: 'activity', to: { name: 'platformFeatures', query: { tab: 'moduleActivity' } } },
      { key: 'credit', to: { name: 'developer', query: { tab: 'credit' } } },
      { key: 'wishlist', to: { name: 'analytics', query: { cat: 'pe', page: 'wishlist' } } }
    ])
  })
})
