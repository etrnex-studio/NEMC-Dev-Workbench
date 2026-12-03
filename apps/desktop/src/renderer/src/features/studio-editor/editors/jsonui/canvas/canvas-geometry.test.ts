import { describe, expect, it } from 'vitest'
import type { JsonUiSceneNode } from '../../../../../../../shared/dto/studio-editor'
import { hitTestNextUnderCursor, hitTestSceneNode } from './canvas-geometry'

function makeNode(
  path: string,
  rect: readonly [number, number, number, number],
  layer = 0,
  type: JsonUiSceneNode['type'] = 'image'
): JsonUiSceneNode {
  return {
    id: path,
    path,
    parentPath: '/main',
    name: path.split('/').at(-1) ?? path,
    type,
    rect,
    clip: null,
    layer,
    anchorFrom: 'top_left',
    anchorTo: 'top_left',
    offset: [rect[0], rect[1]],
    visible: true,
    inheritedFrom: ''
  }
}

describe('canvas-geometry focused hit priority', () => {
  const back = makeNode('/main/back', [10, 10, 80, 40], 1)
  const front = makeNode('/main/front', [20, 15, 40, 20], 5)
  const nodes = [back, front]

  it('picks highest-layer control when nothing is focused', () => {
    expect(hitTestSceneNode(nodes, [30, 20])?.path).toBe('/main/front')
  })

  it('gives maximum hit priority to the currently focused control inside its bounds', () => {
    expect(hitTestSceneNode(nodes, [30, 20], '/main/back')?.path).toBe('/main/back')
    // Outside focused bounds still hits other controls normally
    const outside = makeNode('/main/outside', [120, 10, 30, 30], 1)
    expect(hitTestSceneNode([...nodes, outside], [130, 20], '/main/back')?.path).toBe(
      '/main/outside'
    )
  })

  it('cycles overlapping controls on double-click via hitTestNextUnderCursor', () => {
    expect(hitTestNextUnderCursor(nodes, [30, 20], '/main/front')?.path).toBe('/main/back')
    expect(hitTestNextUnderCursor(nodes, [30, 20], '/main/back')?.path).toBe('/main/front')
  })

  it('promotes editable composite top-level control when clicking its read-only inherited child', () => {
    const editBox: JsonUiSceneNode = {
      ...makeNode('/main/edit_box', [20, 20, 140, 24], 1, 'edit_box'),
      parentPath: '/main'
    }
    const innerBg: JsonUiSceneNode = {
      ...makeNode('/main/edit_box/default', [20, 20, 140, 24], 1, 'image'),
      parentPath: '/main/edit_box'
    }
    const placeholder: JsonUiSceneNode = {
      ...makeNode('/main/edit_box/placeholder', [24, 24, 100, 12], 2, 'label'),
      parentPath: '/main/edit_box'
    }
    const editablePaths = new Set(['/main', '/main/edit_box'])
    expect(
      hitTestSceneNode([editBox, innerBg, placeholder], [40, 30], { editablePaths })?.path
    ).toBe('/main/edit_box')
  })

  it('allows clicking a child control even when the root screen is currently focused', () => {
    const screen: JsonUiSceneNode = {
      ...makeNode('/main', [0, 0, 640, 360], 0, 'screen'),
      parentPath: null
    }
    const child = makeNode('/main/btn', [40, 40, 80, 24], 2, 'button')
    expect(hitTestSceneNode([screen, child], [60, 50], '/main')?.path).toBe('/main/btn')
  })
})
