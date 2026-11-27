/** 目录树的查找：当前页所在的分组链（面包屑与展开）、地址中的页面路径。 */
import type { DocPageEntry, DocTreeNode } from '../../../../../shared/dto/devdocs'

/** 从根到目标页的节点链；找不到时为空。 */
export function trailOf(tree: readonly DocTreeNode[], path: string | null): DocTreeNode[] {
  if (!path) return []
  for (const node of tree) {
    if (node.path === path) return [node]
    const inner = trailOf(node.children, path)
    if (inner.length) return [node, ...inner]
  }
  return []
}

const safeDecode = (text: string): string => {
  try {
    return decodeURI(text)
  } catch {
    return text
  }
}

/** 地址里的页面路径会被路由解码，按解码后的写法对到目录中的路径。 */
export function matchPage(pages: readonly DocPageEntry[], raw: string | null): string | null {
  if (!raw) return null
  const decoded = safeDecode(raw)
  return pages.find((p) => p.path === raw || safeDecode(p.path) === decoded)?.path ?? null
}
