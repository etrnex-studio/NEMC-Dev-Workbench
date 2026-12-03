/** JSON UI 离线渲染基础设施出口：贴图缓存、字体与字图集加载、标签离屏位图缓存与像素重采样。 */
export { useProjectFonts, type FontProvider } from './font-loader'
export {
  clearLabelBitmapCache,
  computeBedrockInkOffsetY,
  drawCachedLabelBitmap,
  TEXT_REF_SCALE,
  wrapFormattedLines
} from './label-bitmap-cache'
export { blitSharpPixelArt, isExactIntegerUpscale } from './pixel-resample'
export { drawNativeImagePatch, useProjectTextures, type TextureProvider } from './scene-textures'
export type { RgbaTuple } from './text-format'
