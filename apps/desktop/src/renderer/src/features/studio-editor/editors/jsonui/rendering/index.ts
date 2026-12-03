/** JSON UI 离线渲染基础设施出口：贴图缓存、字体与字图集加载、标签离屏位图缓存与像素重采样。 */
import type { InjectionKey } from 'vue'
import type { useProjectFonts } from './font-loader'
import type { useProjectTextures } from './scene-textures'

export type ProjectFontsHandle = ReturnType<typeof useProjectFonts>
export type ProjectTexturesHandle = ReturnType<typeof useProjectTextures>

export const STUDIO_PROJECT_FONTS_KEY: InjectionKey<ProjectFontsHandle> =
  Symbol('studio-project-fonts')
export const STUDIO_PROJECT_TEXTURES_KEY: InjectionKey<ProjectTexturesHandle> =
  Symbol('studio-project-textures')

export { useProjectFonts, type FontProvider } from './font-loader'
export {
  clearLabelBitmapCache,
  computeBedrockInkOffsetY,
  drawCachedLabelBitmap,
  TEXT_REF_SCALE,
  wrapFormattedLines
} from './label-bitmap-cache'
export {
  blitSharpPixelArt,
  isExactIntegerUpscale,
  releaseResampleScratch,
  snapPixelEdge
} from './pixel-resample'
export { drawNativeImagePatch } from './patch-blit'
export { useProjectTextures, type TextureProvider } from './scene-textures'
export type { RgbaTuple } from './text-format'
