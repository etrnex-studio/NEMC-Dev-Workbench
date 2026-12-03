/** studio-editor 资产子模块出口：工程文件扫描、字体与贴图叠层读取、RGBA 转 PNG 编码。 */
export { readGlyphSheets, readProjectTextures, scanProjectFonts } from './assets.fonts'
export {
  encodeRgbaToPng,
  encodeRgbaToPngAsync,
  encodeSceneRgbaToPngAsync,
  resolveRgbaDimensions
} from './assets.png'
export {
  createStarterProjectFile,
  createStarterUiFile,
  defaultResourcePackRoot,
  isBlockedExternalFile,
  isRealPathInsideDir,
  resolvePackRootForFile,
  scanProjectFiles,
  scanProjectUiAssets,
  type UiStarterTemplate
} from './assets.scan'
