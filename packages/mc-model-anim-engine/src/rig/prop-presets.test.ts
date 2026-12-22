/** 内置武器预设、简易参考盒与挂件刀尖世界坐标计算单元测试。 */
import { describe, expect, it } from 'vitest'
import { mat4FromTranslationRotationScale, mat4Identity } from '../math'
import {
  BUILTIN_PROP_PRESETS,
  buildBuiltinPropPresetDocument,
  buildPrimitiveBoxPropDocument,
  computeAttachmentTipWorldPos,
  PROP_TIP_LOCATOR_NAME,
  resolvePropTipLocalPos
} from './prop-presets'
import { hasRenderableSceneNodes } from './player-rig'

describe('prop-presets', () => {
  it('构建全部 5 种内置武器/盾牌预设，含可渲染网格、高对比纹理与 prop_tip 定位器', () => {
    expect(BUILTIN_PROP_PRESETS).toEqual([
      'mc_sword',
      'mc_chokuto',
      'mc_axe',
      'mc_spear',
      'mc_shield'
    ])
    for (const preset of BUILTIN_PROP_PRESETS) {
      const built = buildBuiltinPropPresetDocument(preset)
      expect(hasRenderableSceneNodes(built.doc)).toBe(true)
      expect(built.texture.width).toBe(16)
      expect(built.texture.height).toBe(16)
      expect(built.texture.rgba.byteLength).toBe(16 * 16 * 4)
      expect(built.defaultTargetBone).toBe(preset === 'mc_shield' ? 'leftItem' : 'rightItem')
      expect(resolvePropTipLocalPos(built.doc)).toEqual(built.tipLocalPos)
      const hasLocator = Object.values(built.doc.nodes).some(
        (n) => n.kind === 'locator' && n.name === PROP_TIP_LOCATOR_NAME
      )
      expect(hasLocator).toBe(true)
      if (preset !== 'mc_shield') {
        // 武器长度轴默认对齐 Bedrock rightItem -Z 方向，scale.z 直接呈纵向 Smear 拉伸
        expect(built.tipLocalPos[2]).toBeLessThan(-10)
        expect(Math.abs(built.tipLocalPos[0])).toBeLessThan(1e-6)
        const stretched = computeAttachmentTipWorldPos({
          boneWorldMat: mat4Identity(),
          offset: [0, 0, 0],
          rotationDeg: [0, 0, 0],
          scale: [1, 1, 2],
          tipLocal: built.tipLocalPos
        })
        expect(stretched[2]).toBeCloseTo(built.tipLocalPos[2] * 2, 4)
      }
    }
  })

  it('构建简易参考盒支持 size / pivotOffset 与 tipMarker 开关', () => {
    const withMarker = buildPrimitiveBoxPropDocument({
      size: [2, 16, 2],
      pivotOffset: [1, 2, -1],
      tipMarker: true
    })
    expect(withMarker.tipLocalPos).toEqual([1, 18, -1])
    expect(resolvePropTipLocalPos(withMarker.doc)).toEqual([1, 18, -1])
    expect(Object.values(withMarker.doc.nodes).filter((n) => n.kind === 'cube')).toHaveLength(2)

    const withoutMarker = buildPrimitiveBoxPropDocument({
      size: [3, 10, 3],
      tipMarker: false
    })
    expect(withoutMarker.tipLocalPos).toEqual([0, 10, 0])
    expect(Object.values(withoutMarker.doc.nodes).filter((n) => n.kind === 'cube')).toHaveLength(1)
  })

  it('computeAttachmentTipWorldPos 按 M_bone * T(offset) * R_ZYX(rot) * S(scale) * tipLocal 精确联动', () => {
    const boneMat = mat4FromTranslationRotationScale([10, 14, -2], [0, 90, 0])
    const pos = computeAttachmentTipWorldPos({
      boneWorldMat: boneMat,
      offset: [0, 2, 0],
      rotationDeg: [0, 0, 90],
      scale: [1, 2, 1],
      tipLocal: [0, 10, 0]
    })
    // scale=(1,2,1) -> (0,20,0); Rz(90) -> (-20,0,0); +offset(0,2,0) -> (-20,2,0);
    // bone Ry(90) maps (-20,2,0) -> (0, 2, 20), + boneT(10,14,-2) -> (10, 16, 18)
    expect(pos[0]).toBeCloseTo(10, 4)
    expect(pos[1]).toBeCloseTo(16, 4)
    expect(pos[2]).toBeCloseTo(18, 4)

    const scaled = computeAttachmentTipWorldPos({
      boneWorldMat: mat4Identity(),
      offset: [1, 2, 3],
      rotationDeg: [0, 0, 0],
      scale: [2, 3, 4],
      tipLocal: [1, 10, 2]
    })
    expect(scaled).toEqual([3, 32, 11])
  })
})
