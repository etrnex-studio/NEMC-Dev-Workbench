import { fail, ok, type Result } from '@workbench/shared'
import type { GithubRepoView } from '../../../shared/dto/vcs'
import type { WebApi } from '../../infra/web-api'
import { GITHUB_API_HEADERS } from './github.scopes'

/** 列出当前账号可访问的仓库，用于克隆时选择。 */

const PER_PAGE = 100
const MAX_PAGES = 3

type Json = Record<string, unknown>
const str = (v: unknown): string => (typeof v === 'string' ? v : '')

function parseList(text: string): Json[] {
  try {
    const value: unknown = JSON.parse(text)
    return Array.isArray(value)
      ? value.filter((v): v is Json => Boolean(v) && typeof v === 'object')
      : []
  } catch {
    return []
  }
}

/** 只收录 github.com 上以 https 克隆的仓库。 */
function toView(repo: Json): GithubRepoView | null {
  const cloneUrl = str(repo['clone_url'])
  if (!cloneUrl.startsWith('https://github.com/')) return null
  const updated = Date.parse(str(repo['pushed_at']) || str(repo['updated_at']))
  return {
    fullName: str(repo['full_name']),
    private: repo['private'] === true,
    description: str(repo['description']).slice(0, 300),
    cloneUrl,
    htmlUrl: str(repo['html_url']),
    updatedAt: Number.isNaN(updated) ? null : updated
  }
}

/** 自己的、协作的与所属组织的仓库，按更新时间排序，最多 MAX_PAGES 页。 */
export async function listUserRepos(api: WebApi, token: string): Promise<Result<GithubRepoView[]>> {
  const repos: GithubRepoView[] = []
  for (let page = 1; page <= MAX_PAGES; page++) {
    const query = `per_page=${PER_PAGE}&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member`
    const res = await api(`https://api.github.com/user/repos?${query}`, {
      method: 'GET',
      headers: { ...GITHUB_API_HEADERS, Authorization: `Bearer ${token}` }
    })
    if (res.status === 401)
      return fail('unauthenticated', 'GitHub 授权已失效', { code: 'token_invalid' })
    if (res.status !== 200) {
      return fail('rejected', `GitHub 返回状态 ${res.status}`, { code: `http_${res.status}` })
    }
    const list = parseList(res.text)
    repos.push(...list.map(toView).filter((r): r is GithubRepoView => r !== null))
    if (list.length < PER_PAGE) break
  }
  return ok(repos)
}
