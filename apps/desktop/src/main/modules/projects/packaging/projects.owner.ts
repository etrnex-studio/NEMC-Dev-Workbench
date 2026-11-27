import { createHash, randomBytes } from 'node:crypto'

/**
 * 归属与绑定用的账号键：sha256(salt + 平台账号键) 的前 16 位（项目模型 §6.1）。
 * 平台账号键本身已是账号 ID 的哈希；每个项目的 salt 不同，无法跨仓库关联同一个人。
 */
export const accountKey = (salt: string, platformKey: string): string =>
  createHash('sha256')
    .update(salt + platformKey)
    .digest('hex')
    .slice(0, 16)

export const newSalt = (): string => randomBytes(16).toString('hex')

/** 绑定的账号键是否属于给定账号：用项目的 salt 派生后比对；项目没有归属信息或没有登录时为 false。 */
export const ownedBy = (
  owner: { readonly salt: string } | undefined,
  key: string,
  platformKey: string | null
): boolean =>
  platformKey !== null && owner !== undefined && key === accountKey(owner.salt, platformKey)
