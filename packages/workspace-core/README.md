# @workbench/workspace-core

本地模组工程的纯逻辑：manifest、项目的 `.mcwb` 目录（`workbench.json`）、项目识别与检查、新建模板、官方工作站（MC Studio）作品的读取与导入计划、打包、模拟审查的检查。只依赖 Node 内置模块与 `@workbench/shared`，不依赖 Electron、平台客户端与界面，不运行子进程；读取目录经 `FileSystemPort` 注入，便于测试。

设计见[项目管理](../../docs/architecture/project-management.md)与[项目模型](../../docs/architecture/project-model.md)，边界见[目录与边界 §4.3](../../docs/architecture/source-layout.md#43-packagesworkspace-core)。

## 公开接口

| 领域       | 接口                                                                                                                                                                                                                                                                                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| manifest   | `parseJsonc`（允许注释与尾逗号）、`readManifest`、`packKind`（按 `modules[].type`）、`replaceUuids`（按文本替换，保留注释与键序）、`editDependencies`（只重写 `dependencies` 数组）、`editHeader`（只替换 header 的名称、描述、版本与最低引擎版本，版本沿用原写法，modules 中与原版本相同的一起改）                                                                                   |
| UUID       | `editPackUuids`（按位置换掉 header 与各模块的 uuid）、`renameDependency`（依赖中的一个 UUID 换成另一个，版本与位置不变）、`sourceUuidsOf` 与 `sameUuids`（源码 UUID 的快照与比较）                                                                                                                                                                                                    |
| 包列表     | `mergePackList`、`planPackLists`（先算出 `world_*_packs.json` 的新内容，可带还没写入的 manifest 与换了 UUID 的包）、`syncPackLists`（算好后写入）                                                                                                                                                                                                                                     |
| 项目标记   | `PROJECT_DIR`、`WORKBENCH_PATH`、`IMAGES_PATH`、`parseWorkbench`（校验，返回 `Result`）、`serializeWorkbench`、`workbenchDefaults`、`newProjectId`（ULID）与其格式 `PROJECT_ID`、`WORKBENCH_LIMITS`、`COVER_PRESETS`                                                                                                                                                                  |
| 识别与检查 | `createNodeFileSystem`、`detectProject`（工作台项目 / 包 / MC Studio 作品 / 无）、`checkProject`（正常、目录不存在、标记丢失、标记不一致）、`safeDirName`（跨平台安全的目录名）                                                                                                                                                                                                       |
| 模板       | `renderTemplate`（空白附加包、材质包、地图；只返回文件列表，不写盘）                                                                                                                                                                                                                                                                                                                  |
| MC Studio  | `parseWorkConfig`、`mapWorkType`、`scanWorks`（遇到 `work.mcscfg` 即停止）、`MC_STUDIO_SKIP`                                                                                                                                                                                                                                                                                          |
| 导入       | `planFiles`（按跳过规则列出要复制的文件）、`copyPlanned`（拒绝绝对路径与 `..`，不覆盖已有文件）、`workbenchFromMcStudio`、`workbenchForRegistration`                                                                                                                                                                                                                                  |
| 打包       | `buildPackage`（各包按相对路径放入、空目录保留、可按改写表替换 UUID）、`planUuidMap`（已有的沿用、新出现的随机生成）                                                                                                                                                                                                                                                                  |
| 模拟审查   | `reviewPackage`（逐阶段检查解开的上传包，返回发现、识别出的包与要交给 Python 的脚本）、`readPackageTree`、`launcherConfig` 与 `readLauncherOutput`（启动脚本的配置与输出）、`pythonFindings`、`mapFindings` 与 `projectPathOf`（包内路径 → 项目路径）、`sortFindings`、`firstFailing`、`REVIEW_RULES`（规则表与出处）、`REVIEW_GAPS`；见[模拟审查](../../docs/architecture/review.md) |

## 测试

`pnpm --filter @workbench/workspace-core test`。涉及文件系统的测试在系统临时目录中生成夹具，结束后删除。
