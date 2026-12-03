/** 继承只读控件的源控件定位辅助：分别解析「父控件源（不可读链最顶层）」与「当前控件源」。 */
import type { JsonUiSceneNode } from '../../../../../../../shared/dto/studio-editor'

export interface SourceTarget {
  readonly scope: 'parent' | 'current'
  readonly ref: string
  readonly filePath: string
  readonly nodePath: string
  readonly writable: boolean
  readonly fileName: string
}

export interface InheritedSourceScopes {
  readonly parent: SourceTarget | null
  readonly current: SourceTarget | null
}

function baseNameOf(filePath: string): string {
  const norm = filePath.replaceAll('\\', '/')
  const idx = norm.lastIndexOf('/')
  return idx >= 0 ? norm.slice(idx + 1) : norm
}

function rootPathOfRef(ref: string): string {
  const name = ref.split('.').at(-1) ?? ''
  return name ? `/${name}` : '/'
}

function targetFromTemplate(
  node: JsonUiSceneNode,
  scope: 'parent' | 'current'
): SourceTarget | null {
  if (!node.inheritedFrom || !node.templateFile) return null
  return {
    scope,
    ref: node.inheritedFrom,
    filePath: node.templateFile,
    nodePath: rootPathOfRef(node.inheritedFrom),
    writable: Boolean(node.templateWritable),
    fileName: baseNameOf(node.templateFile)
  }
}

function targetFromDefinition(
  node: JsonUiSceneNode,
  scope: 'parent' | 'current'
): SourceTarget | null {
  if (!node.sourceFile || !node.sourcePath) return null
  return {
    scope,
    ref: node.sourceRef || node.inheritedFrom || node.name,
    filePath: node.sourceFile,
    nodePath: node.sourcePath,
    writable: Boolean(node.sourceWritable),
    fileName: baseNameOf(node.sourceFile)
  }
}

/**
 * 为只读继承节点计算两个作用域：
 * - parent：沿只读链向上追溯到的最顶层源控件（优先取其可编辑宿主所继承的顶层模板）；
 * - current：当前选中节点自身定义（或其直接继承模板）对应的源控件。
 */
export function resolveInheritedSourceScopes(
  sceneNode: JsonUiSceneNode,
  sceneNodes: readonly JsonUiSceneNode[],
  editablePaths: ReadonlySet<string>
): InheritedSourceScopes {
  const byPath = new Map(sceneNodes.map((n) => [n.path, n]))
  let topReadOnly: JsonUiSceneNode = sceneNode
  let hostEditable: JsonUiSceneNode | null = null
  let cur: JsonUiSceneNode | undefined = sceneNode
  while (cur?.parentPath) {
    const parent = byPath.get(cur.parentPath)
    if (!parent) break
    if (editablePaths.has(parent.path)) {
      hostEditable = parent
      break
    }
    topReadOnly = parent
    cur = parent
  }

  const parentTarget =
    (hostEditable ? targetFromTemplate(hostEditable, 'parent') : null) ??
    targetFromDefinition(topReadOnly, 'parent') ??
    targetFromTemplate(topReadOnly, 'parent')

  const currentTarget =
    targetFromTemplate(sceneNode, 'current') ?? targetFromDefinition(sceneNode, 'current')

  return { parent: parentTarget, current: currentTarget }
}
