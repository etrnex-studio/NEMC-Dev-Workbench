/** 继承只读节点双作用域源控件定位测试。 */
import { describe, expect, it } from 'vitest'
import type { JsonUiSceneNode } from '../../../../../../../shared/dto/studio-editor'
import { resolveInheritedSourceScopes } from './source-navigation'

function node(partial: Partial<JsonUiSceneNode> & { path: string }): JsonUiSceneNode {
  return {
    id: partial.path,
    parentPath: null,
    name: partial.path.split('/').at(-1) ?? partial.path,
    type: 'panel',
    rect: [0, 0, 100, 30],
    clip: null,
    layer: 0,
    anchorFrom: 'top_left',
    anchorTo: 'top_left',
    offset: [0, 0],
    visible: true,
    inheritedFrom: '',
    ...partial
  }
}

describe('resolveInheritedSourceScopes', () => {
  it('separates parent top-level template source from current selected node source', () => {
    const host = node({
      path: '/main/buy_btn',
      parentPath: '/main',
      inheritedFrom: 'widgets.primary_btn',
      templateFile: 'C:/proj/rp/ui/widgets.json',
      templateWritable: true
    })
    const iconWrap = node({
      path: '/main/buy_btn/icon',
      parentPath: '/main/buy_btn',
      sourceRef: 'widgets.primary_btn',
      sourceFile: 'C:/proj/rp/ui/widgets.json',
      sourcePath: '/primary_btn/icon',
      sourceWritable: true,
      inheritedFrom: 'icons.coin_icon',
      templateFile: 'C:/proj/rp/ui/icons.json',
      templateWritable: true
    })
    const glyph = node({
      path: '/main/buy_btn/icon/glyph',
      parentPath: '/main/buy_btn/icon',
      sourceRef: 'icons.coin_icon',
      sourceFile: 'C:/proj/rp/ui/icons.json',
      sourcePath: '/coin_icon/glyph',
      sourceWritable: true
    })

    const scopes = resolveInheritedSourceScopes(
      glyph,
      [host, iconWrap, glyph],
      new Set(['/main', '/main/buy_btn'])
    )
    expect(scopes.parent).toMatchObject({
      ref: 'widgets.primary_btn',
      filePath: 'C:/proj/rp/ui/widgets.json',
      nodePath: '/primary_btn',
      writable: true
    })
    expect(scopes.current).toMatchObject({
      ref: 'icons.coin_icon',
      filePath: 'C:/proj/rp/ui/icons.json',
      nodePath: '/coin_icon/glyph',
      writable: true
    })
  })
})
