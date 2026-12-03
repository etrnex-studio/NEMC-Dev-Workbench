# ADR-0031：标准项目文件结构对象、上传投影聚合与导入收口

> 状态：已接受 · 日期：2026-12-03

## 背景

项目导入、打包与模拟审查在演进中形成了多套割裂的文件结构表示：

1. **导入探测与渠道割裂**：早期 `detectProject` 仅扫描 1~2 层固定目录；压缩包导入无差别剥离唯一顶层目录，导致单包被铺平到根目录且嵌套 `.mcpack` 漏扫；「登记已有文件夹」对含 `work.mcscfg` 的 MC Studio 目录一刀切拒绝，无法直接原位置标记导入。
2. **非基岩版文件干扰与缺省字段**：真实工程中常混有文档/构建目录里的非基岩版 `manifest.json` 与缺省 `header.name` 的旧版包，原有逻辑缺少严格判定与目录名兜底。
3. **打包与模拟审查结构重复**：模拟审查需先将整个项目压成 `package.zip` 再全量解压回磁盘，随后经 `review/layout.ts` 另行解析包布局与反推项目路径，与打包收集逻辑重复且存在大世界/多图 I/O 浪费。
4. **多余的世界路径假设**：实际存档类项目（地图、联机大厅）仅存在唯一标准结构——项目根目录本身即为世界目录（同时含 `level.dat` 与 `db/`），不存在多世界或异形子目录世界结构。

## 决策

1. **单世界唯一标准结构与忠实复制原则**：
   - 世界目录固定为项目根目录 `.`（同时含 `level.dat` 与 `db/`），不再引入 `.mcwb` 的 `world` 字段，也不做子目录世界猜测。
   - 导入不改写或重排用户的包目录结构；压缩包经 `resolveContentRoot` 仅剥离纯外层包装壳或唯一顶层标准世界目录（使上传包 `world/` 落回项目根 `.`），绝不剥离单包目录本身。
2. **引入唯一标准项目结构对象 `BedrockProject` 与加载器 `loadBedrockProject`**（位于 `packages/workspace-core`）：
   - 统一描述项目类型与权威来源（`.mcwb` > 平台组件 / `work.mcscfg` > 结构推断）、根目录标准世界 `world`、多包清单 `packs`（受控 4 层递归边界发现，含 `manifest`、平台类型文件夹 `entities`/`textures`/`shader`、`inWorldContainer`、`inPackList` 与空 `header.name` 兜底）、工程标记 `markers` 与结构化 `diagnostics`。
   - 统一项目忽略规则表（`project/exclude.ts`），供结构扫描、打包收集、模拟审查与编辑器共同引用；`classifyManifest` 严格区分基岩版包清单与普通 `manifest.json`。
3. **「登记已有文件夹」直接支持 MC Studio 作品目录**：
   - 当所选目录包含有效 `work.mcscfg` 时，不再拒绝登记；直接读取其中的权威类型与名称，在原位置仅写入 `.mcwb/workbench.json`（保留 `createdWith.method = 'mcstudio'` 与 `source = 'mcstudio:<uid>'`），不修改或删除原目录中的官方配置。
4. **打包与模拟审查聚合到统一上传投影 `planProjectUpload`**：
   - `planProjectUpload` 基于项目结构生成权威的 `ProjectUploadPlan`（包含 `uploadPath ↔ projectPath` 精确映射表、供审查直读的只读虚拟树 `toPackageTree()` 与轻量脚本物化 `materializeFiles()`）。
   - `buildPackage` 与模拟审查（`review.run.ts`）共用同一份投影：静态审查阶段直接读取虚拟树（含世界包列表 `Addon` 补丁，与上传 zip 100% 字节一致），不再先全量打 zip 再解压；仅当需运行 Python 2.7 检查时轻量物化 `.py` 脚本；审查结果经 `plan.projectPathOf` 精确映射回源项目路径。

## 影响

- 导入、项目加载、打包导出、模拟审查与开发测试全部收敛到同一套标准结构模型与唯一忽略规则，`.mcwb/workbench.json` 保持极简 `version: 1` 无冗余字段。
- 多包工程（含 MC Studio 多包作品目录与嵌套 `.mcaddon`）与标准单世界存档包在任意导入入口下均可直接识别与忠实保留。
- 模拟审查省去整包 zip 压缩与全量解压往返，且结果路径映射与真实上传包严格同源。
