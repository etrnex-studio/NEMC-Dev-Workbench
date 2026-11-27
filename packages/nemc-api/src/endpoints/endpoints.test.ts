import { describe, expect, it } from 'vitest'
import { endpoints } from './endpoints.gen'
import { downloadResUrl } from './studio'

describe('端点路径参数的编码', () => {
  it('普通参数编码为一个路径段', () => {
    expect(endpoints.getMailDetail.path('a/b?c#d')).toBe('mailbox/a%2Fb%3Fc%23d')
    expect(downloadResUrl.path('pe', '1/x')).toBe('items/pe/1%2Fx/download_res_url')
  })

  it('可选参数：作条件时不编码，取值时编码', () => {
    expect(endpoints.postCategory.path('pe', undefined)).toBe('items/categories/pe/upload')
    expect(endpoints.postCategory.path('pe', '1#')).toBe('items/categories/pe/1%23/update')
    expect(endpoints.postCraftsPlans.path(undefined)).toBe('crafts/plans/create')
    expect(endpoints.operateGroupByGameType.path('pe', '1', 'g/1')).toBe('goods/pe/1/groups/g%2F1')
  })

  it('查询值与带斜杠的路径片段', () => {
    expect(endpoints.getCommonConfig.path('a b&c')).toBe('setting/common/?name=a%20b%26c')
    expect(endpoints.getDayAnalysis.path('/adv/')).toBe('data_analysis/adv/day_detail/')
    expect(endpoints.getFansData.path('/day fans/')).toBe('data_analysis/day%20fans/')
  })
})
