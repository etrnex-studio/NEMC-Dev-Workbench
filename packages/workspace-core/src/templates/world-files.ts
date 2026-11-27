/** 新世界与包列表的文件：模板新建世界类项目、给没有世界的项目“创建世界”时共用。 */
import type { PackKind } from '@workbench/shared'
import { mergePackList, PACK_LIST_FILES, packListText, type OwnPack } from '../packs/pack-lists'
import { createLevelDat } from '../world/level-dat'
import { PLACEHOLDER, type TemplateFile } from './pack-files'

export interface WorldOptions {
  /** 0 生存、1 创造、2 冒险。 */
  readonly gameType: number
  /** 0 和平、1 简单、2 普通、3 困难。 */
  readonly difficulty: number
  /** 1 无限、2 平坦。 */
  readonly generator: number
  /** 64 位种子的十进制文本。 */
  readonly seed: string
  readonly cheats: boolean
}

const prefixed = (base: string, path: string): string => (base ? `${base}/${path}` : path)

/** 世界文件：level.dat 与 level.dat_old、levelname.txt、db/ 的占位文件。now 为秒。 */
export function worldFiles(
  name: string,
  options: WorldOptions & { readonly now: number },
  base = ''
): TemplateFile[] {
  const level = createLevelDat({ ...options, name, seed: BigInt(options.seed) })
  return [
    { path: prefixed(base, 'level.dat'), content: level },
    { path: prefixed(base, 'level.dat_old'), content: level },
    { path: prefixed(base, 'levelname.txt'), content: name },
    { path: prefixed(base, `db/${PLACEHOLDER}`), content: '' }
  ]
}

/** 两个包列表文件，只含项目自己的包。 */
export function packListFiles(own: readonly OwnPack[], base = ''): TemplateFile[] {
  return (Object.keys(PACK_LIST_FILES) as PackKind[]).map((kind) => ({
    path: prefixed(base, PACK_LIST_FILES[kind]),
    content: packListText(
      mergePackList(
        [],
        own.filter((p) => p.kind === kind)
      )
    )
  }))
}
