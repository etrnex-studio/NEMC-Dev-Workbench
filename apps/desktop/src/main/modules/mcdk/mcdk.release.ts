/** 从上游发布页下载 latest：只认官方仓库的 mcdk_win32_x64.zip，按发布页给出的 SHA256 校验后解压安装。 */
import { z } from 'zod'
import { fail, isOk, mapOk, ok, type Result } from '@workbench/shared'
import { installArchive, type ArchiveTools } from '../../infra/archive-install'
import type { PublicFetch } from '../../infra/public-fetch'
import { versionOfTag } from './mcdk.version'

const REPO = 'GitHub-Zero123/MCDevTool'
const RELEASE_API = `https://api.github.com/repos/${REPO}/releases/latest`
const DOWNLOAD_PREFIX = `https://github.com/${REPO}/releases/download/`
const ASSET = 'mcdk_win32_x64.zip'
const MAX_BYTES = 64 * 1024 * 1024

const releaseSchema = z.object({
  tag_name: z.string().max(64),
  assets: z.array(
    z.object({
      name: z.string(),
      size: z.number(),
      digest: z.string().nullable().optional(),
      browser_download_url: z.string()
    })
  )
})

export interface ReleaseAsset {
  readonly tag: string
  readonly url: string
  readonly sha256: string
  readonly size: number
}

/** 解析发布页：标签必须是版本号，资源地址必须在官方仓库下，必须带 sha256 摘要。 */
export function pickAsset(json: unknown): Result<ReleaseAsset> {
  const parsed = releaseSchema.safeParse(json)
  if (!parsed.success) return fail('unknown', '发布页的格式无法识别', { code: 'release_format' })
  const { tag_name: tag, assets } = parsed.data
  const asset = assets.find((a) => a.name === ASSET)
  const sha256 = /^sha256:([0-9a-f]{64})$/i.exec(asset?.digest ?? '')?.[1]
  if (!versionOfTag(tag) || !asset || !asset.browser_download_url.startsWith(DOWNLOAD_PREFIX)) {
    return fail('unknown', `最新版本没有 ${ASSET}`, {
      code: 'release_asset',
      params: { asset: ASSET }
    })
  }
  if (!sha256)
    return fail('unknown', '发布页没有给出文件摘要，无法校验', { code: 'release_digest' })
  return ok({
    tag,
    url: asset.browser_download_url,
    sha256: sha256.toLowerCase(),
    size: asset.size
  })
}

export interface InstallDeps extends ArchiveTools {
  readonly fetchJson: PublicFetch
  /** <存储>/toolkits/MCDevTool。 */
  readonly root: string
}

/** 读取发布页上的最新版本。 */
export async function latestRelease(
  deps: Pick<InstallDeps, 'fetchJson'>
): Promise<Result<ReleaseAsset>> {
  const got = await deps.fetchJson(RELEASE_API)
  if (!isOk(got)) return got
  const res = got.value
  if (res.status !== 200) {
    return fail('unknown', `无法读取发布页（HTTP ${res.status}）`, {
      code: 'release_http',
      params: { status: res.status }
    })
  }
  try {
    return pickAsset(JSON.parse(res.text))
  } catch {
    return fail('unknown', '发布页的格式无法识别', { code: 'release_format' })
  }
}

/** 下载并解压到 <root>/<标签>/；同一标签已安装时覆盖。返回安装的标签。 */
export async function installLatest(
  deps: InstallDeps,
  onProgress: (received: number, total: number) => void
): Promise<Result<string>> {
  const asset = await latestRelease(deps)
  if (!isOk(asset)) return asset
  const { tag, url, sha256 } = asset.value
  const installed = await installArchive(deps, {
    url,
    sha256,
    maxBytes: MAX_BYTES,
    root: deps.root,
    name: tag,
    record: { tag, sha256, at: Date.now() },
    onProgress
  })
  return mapOk(installed, () => tag)
}
