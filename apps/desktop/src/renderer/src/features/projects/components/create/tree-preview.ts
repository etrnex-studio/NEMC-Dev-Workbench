/** 确认步的文件树预览：把节点渲染成带连线的文本，注释对齐到同一列。 */

export interface TreeNode {
  readonly name: string
  readonly note?: string
  readonly children?: readonly TreeNode[]
}

type Line = readonly [text: string, note: string | undefined]

function walk(nodes: readonly TreeNode[], prefix: string, lines: Line[]): void {
  nodes.forEach((node, index) => {
    const last = index === nodes.length - 1
    lines.push([`${prefix}${last ? '└─ ' : '├─ '}${node.name}`, node.note])
    if (node.children) walk(node.children, `${prefix}${last ? '   ' : '│  '}`, lines)
  })
}

export function renderTree(root: string, nodes: readonly TreeNode[]): string {
  const lines: Line[] = [[root, undefined]]
  walk(nodes, '', lines)
  const width = Math.max(0, ...lines.filter(([, note]) => note).map(([text]) => text.length))
  return lines.map(([text, note]) => (note ? `${text.padEnd(width)}  # ${note}` : text)).join('\n')
}
