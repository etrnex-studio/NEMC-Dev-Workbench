/** 合并可编辑文档节点与运行时展开的继承/网格只读子节点，供节点树展开定位与只读标色。 */
import type {
  JsonUiControlKind,
  JsonUiEditableNode,
  JsonUiSceneNode
} from '../../../../../../../shared/dto/studio-editor'

export interface TreeDisplayNode {
  readonly id: string
  readonly path: string
  readonly name: string
  readonly type: JsonUiControlKind
  readonly inheritsBaseScreen?: boolean
  readonly visible: boolean
  readonly editable: boolean
  readonly inheritedFrom: string
  readonly children: TreeDisplayNode[]
}

function normalizeFileKey(p: string | null | undefined): string {
  return (p ?? '').replaceAll('\\', '/').toLowerCase()
}

function fromEditable(
  node: JsonUiEditableNode,
  byPath: Map<string, TreeDisplayNode>,
  sceneTypeByPath: ReadonlyMap<string, JsonUiControlKind>
): TreeDisplayNode {
  const effectiveType =
    node.props['type'] !== undefined ? node.type : (sceneTypeByPath.get(node.path) ?? node.type)
  const out: TreeDisplayNode = {
    id: node.id,
    path: node.path,
    name: node.name,
    type: effectiveType,
    ...(node.inheritsBaseScreen ? { inheritsBaseScreen: true } : {}),
    visible: node.visible,
    editable: true,
    inheritedFrom: node.extendsRef,
    children: node.children.map((c) => fromEditable(c, byPath, sceneTypeByPath))
  }
  byPath.set(out.path, out)
  return out
}

function attachSceneNode(
  sn: JsonUiSceneNode,
  byPath: Map<string, TreeDisplayNode>,
  ctx: {
    readonly activeFileKey: string
    readonly editableAstPaths: ReadonlySet<string>
  }
): void {
  if (byPath.has(sn.path)) return
  const sameFileEditable =
    Boolean(ctx.activeFileKey) &&
    normalizeFileKey(sn.sourceFile) === ctx.activeFileKey &&
    typeof sn.sourcePath === 'string' &&
    ctx.editableAstPaths.has(sn.sourcePath)
  const item: TreeDisplayNode = {
    id: sn.id,
    path: sn.path,
    name: sn.name,
    type: sn.type,
    visible: sn.visible,
    editable: sameFileEditable,
    inheritedFrom: sn.inheritedFrom || sn.sourceRef || '',
    children: []
  }
  byPath.set(sn.path, item)
  const parent = sn.parentPath ? byPath.get(sn.parentPath) : undefined
  if (parent) parent.children.push(item)
}

export function mergeDisplayTree(
  editableNodes: readonly JsonUiEditableNode[],
  sceneNodes: readonly JsonUiSceneNode[],
  activeFilePath?: string | null
): TreeDisplayNode[] {
  const byPath = new Map<string, TreeDisplayNode>()
  const activeFileKey = normalizeFileKey(activeFilePath)
  const sceneTypeByPath = new Map<string, JsonUiControlKind>()
  for (const sn of sceneNodes) {
    sceneTypeByPath.set(sn.path, sn.type)
    if (sn.sourcePath && activeFileKey && normalizeFileKey(sn.sourceFile) === activeFileKey) {
      sceneTypeByPath.set(sn.sourcePath, sn.type)
    }
  }
  const roots = editableNodes.map((n) => fromEditable(n, byPath, sceneTypeByPath))
  const editableAstPaths = new Set(byPath.keys())
  for (const sn of sceneNodes) {
    attachSceneNode(sn, byPath, { activeFileKey, editableAstPaths })
  }
  return roots
}

/** 格式化节点树路径（从根算起但去掉最顶层，适配 ModSDK 相对控件路径习惯）。 */
export function formatControlTreePath(nodePath: string): string {
  const segs = nodePath.split('/').filter(Boolean)
  if (segs.length <= 1) return '/'
  return `/${segs.slice(1).join('/')}`
}

export function filterDisplayTree(list: readonly TreeDisplayNode[], q: string): TreeDisplayNode[] {
  if (!q) return [...list]
  const out: TreeDisplayNode[] = []
  for (const n of list) {
    const children = filterDisplayTree(n.children, q)
    if (n.name.toLowerCase().includes(q) || n.type.includes(q) || children.length > 0) {
      out.push({ ...n, children })
    }
  }
  return out
}

export function collectDisplayPaths(
  list: readonly TreeDisplayNode[],
  out: Set<string>,
  onlyEditable = false
): void {
  for (const n of list) {
    if (!onlyEditable || n.editable) out.add(n.path)
    collectDisplayPaths(n.children, out, onlyEditable)
  }
}

export function indexEditableTree(
  nodes: readonly JsonUiEditableNode[],
  out: Map<string, JsonUiEditableNode>
): void {
  for (const node of nodes) {
    out.set(node.path, node)
    indexEditableTree(node.children, out)
  }
}

export function buildScenePathMap(
  byPath: ReadonlyMap<string, JsonUiEditableNode>,
  nodes: readonly JsonUiSceneNode[],
  activeFilePath: string | null
): Map<string, string> {
  const map = new Map<string, string>()
  for (const path of byPath.keys()) map.set(path, path)
  const activeKey = normalizeFileKey(activeFilePath)
  if (!activeKey) return map
  for (const sn of nodes) {
    if (
      normalizeFileKey(sn.sourceFile) === activeKey &&
      sn.sourcePath &&
      byPath.has(sn.sourcePath)
    ) {
      map.set(sn.path, sn.sourcePath)
    }
  }
  return map
}

export function findNearestEditable(
  byPath: ReadonlyMap<string, JsonUiEditableNode>,
  sceneToAst: ReadonlyMap<string, string>,
  path: string | null
): JsonUiEditableNode | null {
  if (!path) return null
  const segs = path.split('/').filter(Boolean)
  for (let i = segs.length; i >= 1; i -= 1) {
    const candidate = `/${segs.slice(0, i).join('/')}`
    const found = byPath.get(sceneToAst.get(candidate) ?? candidate)
    if (found) return found
  }
  return null
}
