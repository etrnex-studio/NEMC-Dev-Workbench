/** @workbench/workspace-core：本地模组工程能力，职责与边界见 docs/architecture/source-layout.md §4.3。 */
export { parseJsonc } from './manifest/jsonc'
export { classifyManifest, packKind, readManifest } from './manifest/manifest'
export type {
  Manifest,
  ManifestClassification,
  ManifestDependency,
  ManifestHeader,
  ManifestModule,
  ManifestPackKind
} from './manifest/manifest'
export { replaceUuids } from './manifest/replace-uuids'
export { editDependencies, renameDependency } from './manifest/edit-dependencies'
export { editHeader, type HeaderChange } from './manifest/edit-header'
export { editPackUuids, type PackUuidRewrite } from './manifest/edit-uuids'
export { buildPackage, PACKAGE_LIMITS } from './packaging/package'
export { planProjectUpload } from './packaging/upload-plan'
export type { ProjectUploadPlan, UploadEntry, UploadPlanInput } from './packaging/upload-plan'
export { collectTree, isPackageSkipped } from './packaging/collect'
export {
  createLevelDat,
  editLevelDat,
  GAME_RULES,
  parseLevelDat,
  randomSeed,
  type GameRule,
  type LevelChange,
  type LevelSummary
} from './world/level-dat'
export {
  mergePackList,
  PACK_LIST_FILES,
  packListText,
  planPackLists,
  readPackList,
  syncPackLists,
  type OwnPack,
  type PackListEntry,
  type PackListWrite
} from './packs/pack-lists'
export { packFiles, type PackSpec } from './templates/pack-files'
export { packListFiles, worldFiles, type WorldOptions } from './templates/world-files'
export type { PackageInput, PackageResult } from './packaging/package'
export { planUuidMap, sameUuids, sourceUuidsOf } from './packaging/uuid-map'
export { parseWorkbench, serializeWorkbench, workbenchDefaults } from './config/workbench'
export { IMAGES_PATH, PROJECT_DIR, WORKBENCH_PATH } from './config/project-dir'
export { COVER_PRESETS, WORKBENCH_LIMITS } from './config/workbench-limits'
export { newProjectId, PROJECT_ID } from './config/project-id'
export { isWorldType, PROJECT_TYPES } from './config/workbench.types'
export type {
  CreationMethod,
  PackKind,
  ProjectType,
  WorldType,
  WorkbenchAppearance,
  WorkbenchBinding,
  WorkbenchCover,
  WorkbenchCreatedWith,
  WorkbenchFile,
  WorkbenchOwner,
  WorkbenchPack,
  WorkbenchRelation
} from './config/workbench.types'
export type { DirEntry, FileSystemPort } from './ports'
export { createNodeFileSystem } from './project/node-file-system'
export {
  diagnosticMessages,
  hasStandardWorld,
  isIgnoredStructureDir,
  loadBedrockProject,
  resolveContentRoot,
  scanProjectPacks
} from './project/structure'
export type {
  AuthorityHint,
  BedrockPack,
  BedrockProject,
  BedrockWorld,
  DetectionKind,
  LoadProjectOptions,
  PackTypeFolders,
  ProjectMarkers,
  StructureDiagnostic,
  StructureDiagnosticCode,
  StructureDiagnosticSeverity,
  TypeAuthority
} from './project/structure'
export { checkProject } from './project/check'
export type { ProjectCheckTarget, ProjectHealth } from './project/check'
export { safeDirName } from './project/dir-name'
export { renderTemplate } from './templates/blank'
export type { RenderedTemplate, TemplateFile, TemplateOptions } from './templates/blank'
export { mapWorkType, parseWorkConfig } from './mcstudio/work-config'
export type { WorkConfig, WorkLanguage, WorkTypeMapping } from './mcstudio/work-config'
export * from './review'
export { MC_STUDIO_SKIP, scanWorks } from './mcstudio/scan'
export type { WorkCandidate } from './mcstudio/scan'
export { PLAN_FILE_LIMIT, planFiles } from './import/plan-files'
export type { FilePlan, PlanFilesOptions } from './import/plan-files'
export { copyPlanned } from './import/copy-planned'
export type { CopyPlannedOptions } from './import/copy-planned'
export { workbenchForRegistration, workbenchFromMcStudio } from './import/workbench-builders'
export type {
  ProjectSummary,
  RegistrationContext,
  WorkbenchBuildContext
} from './import/workbench-builders'
