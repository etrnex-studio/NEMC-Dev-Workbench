import { describe, expect, it } from 'vitest'
import type {
  JsonUiEditableNode,
  JsonUiSceneNode
} from '../../../../../../../shared/dto/studio-editor'
import { formatControlTreePath, mergeDisplayTree } from './tree-display'

describe('tree-display helpers', () => {
  it('formats node path excluding the top-most root layer', () => {
    expect(formatControlTreePath('/main/root_panel/bg/title')).toBe('/root_panel/bg/title')
    expect(formatControlTreePath('/main/title')).toBe('/title')
    expect(formatControlTreePath('/main')).toBe('/')
  })

  it('never appends unmatched phantom root nodes and ignores cross-file sourcePath collisions', () => {
    const editable: JsonUiEditableNode[] = [
      {
        id: '/content',
        path: '/content',
        key: 'content',
        name: 'content',
        extendsRef: '',
        type: 'stack_panel',
        visible: true,
        props: { type: 'stack_panel' },
        children: []
      }
    ]
    const sceneNodes: JsonUiSceneNode[] = [
      {
        id: '/ghost_screen',
        path: '/ghost_screen',
        parentPath: null,
        name: 'ghost_screen',
        type: 'panel',
        rect: [0, 0, 100, 100],
        clip: null,
        layer: 0,
        anchorFrom: 'top_left',
        anchorTo: 'top_left',
        offset: [0, 0],
        visible: true,
        inheritedFrom: '',
        sourceFile: 'D:/pack/ui/other.json',
        sourcePath: '/content'
      }
    ]
    const tree = mergeDisplayTree(editable, sceneNodes, 'D:/pack/ui/current.json')
    expect(tree.map((n) => n.path)).toEqual(['/content'])
    expect(tree[0]?.type).toBe('stack_panel')
  })
})
