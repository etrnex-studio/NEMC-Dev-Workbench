# 模拟审查

> 状态：生效 · 更新：2026-12-31

模拟审查在本地按推断的机审流程检查**推送时会上传的包**：直接基于与推送打包共用的上传视图投影（`planProjectUpload`）在内存中构造上传树并逐阶段检查，仅在需要运行 Python 2.7 检查时按需物化 `.py` 脚本。它是 [ADR-0012](../project/decisions/0012-client-scope-and-copy.md) 的例外，边界见 [ADR-0025](../project/decisions/0025-machine-review-simulation.md)：规则集中在一个随应用发布的数据文件里，每条都有出处；结果只说明本地检查发现了什么，不代表能通过机审。

证据等级按[文档规范 §4](../conventions/documentation.md#4-平台事实的证据等级)：**A** 为机审的实际返回，**B** 为官方公开页面的原文，**C** 为推断。

## 1. 流程

```mermaid
sequenceDiagram
  participant UI as 项目详情 · 审查
  participant RV as main/modules/review
  participant PK as projects（上传视图端口）
  participant WC as workspace-core/review
  participant PY as Python 2.7（启动脚本）
  UI->>RV: review:start（项目 ID）
  RV->>PK: 生成上传视图 planProjectUpload（同打包布局与额度）
  RV->>WC: archive → packs → structure → manifest → json → content，python 中不需要 Python 的部分
  RV->>PY: 按需物化 .py 到 tmp/review-<随机>/scripts/，隔离运行启动脚本
  RV-->>UI: review:progress（阶段、比例、当前文件）
  RV->>RV: 经 plan.projectPathOf 映射回项目路径，保存 review/<项目 ID>/last.json，清理临时目录
  RV-->>UI: 结果
```

- **审查的是上传视图**：与推送打包共用 `planProjectUpload`（相同的目录结构、排除规则、世界包列表 `"type": "Addon"` 兜底与条目/体积上限 `PACKAGE_LIMITS`），但不写 zip、不改写 UUID、不改动项目文件，仅在运行 Python 阶段时将待检 `.py` 脚本物化到临时目录。
- **全部阶段都跑完**：每个阶段都报告全部发现；`firstFailing` 标出第一个有错误的阶段（机审每次只返回一个错误码，平台可能在这里停止，C）。
- **同一时间只运行一个**（`review_busy`），可以取消（`review_cancelled`，收集视图与物化脚本时在条目之间停下）；完成、取消或失败都删除临时目录，删除失败只记日志、不影响结果；应用启动时清理上次中断留下的 `tmp/review-*` 与系统临时目录的 `nw-review-*`，退出时结束运行中的审查。
- 额度上限与打包一致（整个项目 6 万个条目、2 GB，`PACKAGE_LIMITS`）：能推送的项目也能审查。
- 不提供根目录条目的选择与修复动作，审查的就是推送会上传的包；不模拟平台侧的检查（核价、加密、版本比较、性能检测、UUID 冲突）。

## 2. 模块边界

| 位置                                                                  | 职责                                                                                                                                                                                                                     |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/desktop/src/shared/dto/review.ts`、`shared/ipc/areas/review.ts` | 结果、进度与状态的类型；`review:*` 通道与 `review:progress` 事件                                                                                                                                                         |
| `packages/workspace-core/src/review/`                                 | 纯逻辑：规则表与出处（`rules.ts`）、各阶段检查（`stages/`）、包的识别与路径映射（`layout.ts`）、白名单与差异表、启动脚本的配置与输出、输出转成结果（`python/`）                                                          |
| `apps/desktop/src/main/modules/review/`                               | 编排：经端口获取上传视图（`ProjectUploadPlan`）、调用 workspace-core、按需物化脚本并运行启动脚本（隔离、超时、取消、进度）、上次结果、IPC。项目的上传视图、资源库的 `tmp/`、存储根目录与 Python 环境都由组合根以端口注入 |
| `apps/desktop/resources/review/review_launcher.py`                    | 随应用发布的 Python 2.7 启动脚本：通用执行器，规则数据全部来自配置；打包后位于 `app.asar.unpacked`                                                                                                                       |
| `renderer/src/features/projects/components/detail/review/`            | 项目详情的“审查”标签页：运行卡片与结果                                                                                                                                                                                   |

## 3. 等级

| 等级 | 含义                                                                       | 规则                                                                                                                                         |
| ---- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 错误 | 机审实测会报（A）                                                          | pylint 的 E0401、E0611、E1136、E0633、E0602；Python 语法错误（错误码 8）；`__import__`；JSON 解码失败与无效（`json-encoding`、`json-parse`） |
| 警告 | 官方文档或平台环境明确不让用，机审是否拦截未实测；或本地 pylint 的其他消息 | 结构类规则（§4）、白名单之外的导入、`exec` 与 `eval`、pylint 的其他 E 消息                                                                   |

E1101、E1102、E1111 本地 pylint 1.9 会报、机审确认不报（A），运行时关闭。门槛未知、只能报告本地事实的项（贴图大小 26、文件名长度 27、地图版本 31）不检查。

## 4. 阶段与规则

规则 ID 即界面文案键 `review.rules.<id>`，参数见 `ReviewFinding.params`。错误码出自官方《打包错误信息汇整》（B），世界的包列表出自《资源上传规则》（B）。

| 阶段      | 规则 ID                     | 错误码 | 参数                                           | 内容                                                                                                                                                                    |
| --------- | --------------------------- | ------ | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| archive   | `name-non-ascii`            | 16     | `name`                                         | 文件或文件夹名含可打印 ASCII 以外的字符                                                                                                                                 |
| archive   | `mcp-file`                  | 36     | —                                              | 包里有已编译的 `.mcp`                                                                                                                                                   |
| packs     | `type-folder-missing`       | 24     | `pack`、`kind`、`folder`                       | manifest 声明为行为包却没有 `entities/`，声明为资源包却没有 `textures/` 与 `shader/`                                                                                    |
| packs     | `unrecognized-folder`       | 24     | `folder`                                       | 放包的位置有既没有类型文件夹也没有 manifest 的文件夹                                                                                                                    |
| packs     | `resource-has-entities`     | 10     | `pack`                                         | 资源包里有 `entities/`，会被识别成行为包                                                                                                                                |
| packs     | `root-extra-files`          | 24     | `name`                                         | 放包的位置（附加包为 zip 根目录，材质包为外层文件夹）有文件夹以外的文件                                                                                                 |
| packs     | `resource-pack-folder`      | 20     | `pack`                                         | `manifest.json` 同级有名为 `resource_pack` 的文件夹                                                                                                                     |
| structure | `world-root`                | 10     | `count`                                        | 地图、联机大厅的 zip 不是唯一的顶层文件夹                                                                                                                               |
| structure | `world-file-missing`        | 30 / 6 | `name`                                         | 缺 `level.dat`（30），或 `level.dat_old`、`levelname.txt`、`db/`（6）                                                                                                   |
| structure | `level-dat-unreadable`      | 30     | —                                              | `level.dat` 不能按 NBT 读出                                                                                                                                             |
| structure | `addon-has-level`           | 13     | —                                              | 附加包、材质包里有 `level.dat`                                                                                                                                          |
| structure | `structures-depth`          | 6      | `depth`                                        | `structures/` 下的相对路径超过 2 段                                                                                                                                     |
| manifest  | `manifest-missing`          | 10     | `pack`                                         | 有 `entities/` 的行为包没有 `manifest.json`                                                                                                                             |
| manifest  | `min-engine-version`        | 37     | `pack`、`version`（缺失时为空串）              | 行为包、资源包的 `min_engine_version` 缺失或低于 1.18.0                                                                                                                 |
| manifest  | `manifest-encoding`         | 38     | `pack`、`problem`（`encoding`、`comment`）     | manifest 不是 UTF-8，或含块注释                                                                                                                                         |
| manifest  | `pack-list-mismatch`        | —      | `list`、`uuid`、`problem`                      | 世界的 `world_*_packs.json` 与世界里的包不一致：缺少（`missing`）、版本不同（`version`）、没有 `"type": "Addon"`（`type`）、列表里有世界里没有的包（`unknown`）         |
| json      | `json-encoding`             | 40     | —                                              | `.json` 不是 UTF-8（机审的 UnicodeDecode check error，A；manifest 由 `manifest-encoding` 报告）；同时报一条 `message` 为空串的 `json-parse`，与机审对同一文件报两条一致 |
| json      | `json-parse`                | 40     | `message`                                      | `.json` 解析失败（机审的 invalid json data，A）；与游戏一样允许注释与尾随逗号，带行号                                                                                   |
| json      | `json-nonstandard`          | 40     | `problem`：`bom`、`comment`、`trailing-comma`  | 游戏能读、严格的 JSON 解析不接受的写法（manifest 除外）；机审按严格解析检查是推断（C），所以是警告                                                                      |
| json      | `json-numeric-key`          | 40     | `key`                                          | `xx:数字` 形式的键                                                                                                                                                      |
| content   | `player-render-controllers` | 29     | `count`                                        | 资源包里自定义的 `player.entity.json` 的 `render_controllers` 少于 4 个                                                                                                 |
| content   | `audio-not-ogg`             | 33     | `ext`                                          | 资源包 `sounds/` 下不是 `.ogg` 的音频                                                                                                                                   |
| content   | `ogg-bitrate`               | 33     | `kbps`                                         | `.ogg` 的标称码率（Vorbis 标识头）大于 128 kbps                                                                                                                         |
| content   | `glyph-size`                | 34     | `width`、`height`                              | `font/glyph_*.png` 不是 256×256                                                                                                                                         |
| content   | `sapi`                      | 43     | `what`（`module`、`dependency`、`js`）、`name` | `"type": "script"` 且 `"language": "javascript"` 的模块、`@minecraft/*` 依赖、行为包里的 `.js`                                                                          |
| python    | `editor-leftover`           | 18     | `name`                                         | 编辑器残留：`studio.json`、`.mcs/`、`work.mcscfg`、`.unSaveMark`、`edit.log`                                                                                            |
| python    | `repeated-chars`            | 35     | `name`、`kind`（`identifier`、`file`）         | 名字记号或脚本路径的目录名、文件名有超过 5 个连续相同字符                                                                                                               |
| python    | `syntax`                    | 8      | `message`                                      | Python 2.7 编译失败；这个文件不再做其他检查                                                                                                                             |
| python    | `forbidden-call`            | 18     | `name`                                         | `__import__`（错误，A）；`exec`、`eval`（警告）。属性（`x.eval`）与定义的名字不算                                                                                       |
| python    | `not-whitelisted`           | 18     | `module`                                       | 导入的模块不在白名单里（§6）                                                                                                                                            |
| python    | `pylint`                    | 18     | `messageId`、`symbol`、`message`               | pylint 的消息原文；等级见 §3                                                                                                                                            |

## 5. 包的识别与路径映射

平台先按文件夹名判断资源类型（B：错误码 10、24 的原文；先后顺序为 C）：有 `entities/` 的是行为包（资源包里有它也算行为包），否则有 `textures/` 或 `shader/` 的是资源包，都没有的不被识别。结果的 `recognized` 与 packs 阶段的规则用同一个判断（`platformKindOf`）：报了 `type-folder-missing` 的包不计入它声明的类型，报了 `resource-has-entities` 的包计为行为包；缺 `entities/` 而有 `textures/` 的行为包计为资源包。包的位置按类型档案的上传结构：

| 上传结构                | 放包的位置                                    | 世界                                      |
| ----------------------- | --------------------------------------------- | ----------------------------------------- |
| packs（附加包）         | zip 根目录的各文件夹                          | —                                         |
| wrapped（材质包）       | 外层文件夹 `pack/` 里的各文件夹               | —                                         |
| world（地图、联机大厅） | 世界的 `behavior_packs/*`、`resource_packs/*` | 唯一的顶层文件夹（工作台打包为 `world/`） |

包内路径到项目路径的映射与打包相反：包的相对路径不变（包就在项目根时为 `<类型>_pack/`），材质包去掉 `pack/`，世界类把 `world/` 换成世界目录。映射不到的结果 `projectFile` 为 `null`。`review:open-file` 只接受项目目录内的相对路径：文件用 VS Code 打开到行，目录用系统文件管理器打开。

## 6. Python 阶段

### 6.1 运行

- Python 环境来自设置 › 开发套件的“Python 环境”（`python-env` 模块经端口提供检测结果）：没有可用的 Python 2.7 时为 `skipped`（`no_python`）；是 2.7 但缺少 pylint 或存根 `mc-netease-sdk` 时为 `partial`（`no_pylint`、`no_sdk`），只做语法、名字与导入；pylint 运行中出错也是 `partial`（`lint_failed`）；包里没有 `.py` 时为 `skipped`（`no_scripts`）。
- 校准版本为 `pylint 1.9.3 + astroid 1.6.5`（精确匹配）：实测机审会在嵌套 lambda 场景触发 pylint `#2274` 对应的 `E0602`（该问题在 pylint `1.9.4` 提交 `a499ab28` 修复，A + B），由此将平台机审的 pylint 版本范围收敛为 `1.8.0–1.9.3`，本地取该范围内最高版本 `1.9.3` 及配套 `astroid 1.6.5` 作为校准目标。安装其他版本时在 `PythonModule` 标为 `outdated`、在 `ReviewPythonInfo` 记录 `astroidVersion`、`expectedPylintVersion`、`expectedAstroidVersion` 与 `versionMismatch`，仅作提示，不阻止模拟审查运行。
- 经 Python 环境的隔离运行（`python-env` 服务的 `runIsolated`）执行 `python -E -B review_launcher.py <配置.json>`：与检测相同，新建的空临时目录作为工作目录，`PYLINTRC`、`PYLINTHOME` 指向它，不用 `-s`；10 分钟超时，取消时结束进程。
- 脚本检查没能完成时**只跳过这一部分**，其他阶段的结果照常保存：超时为 `skipped`（`timeout`），解释器不见了为 `skipped`（`no_python`），启动脚本以非 0 退出或输出无法识别为 `skipped`（`failed`），原因写进应用日志。只有取消会让整次审查以 `review_cancelled` 结束。
- 启动脚本里单个文件出错（读不了、路径含系统代码页表示不了的字符、解析时的意外）只记为这个文件的错误，结果里报一条警告 `script-unchecked`（参数 `reason`，路径问题为 `path_encoding`），其余文件照常检查；嵌套过深导致解析器出错（`MemoryError`）按语法错误报告，打包时的 `compile()` 同样会失败。
- 启动脚本把进度行 `@@progress <已完成> <总数> <当前文件>` 写到 stderr，经 `review:progress` 推给界面。

### 6.2 启动脚本

- 逐个脚本用 `compile()` 查语法（与打包相同，不继承脚本自己的 `__future__`）；语法错误的文件不再做其他检查，也不交给 pylint。
- 用 `tokenize` 取名字记号（不含注释与字符串）：禁用的名字与有 6 个以上连续相同字符的名字。用 `ast` 列出导入（模块、`from` 导入的名字、相对层级、行与列）。
- 需要 pylint 时：用 `imp.find_module` 找到 `mod`、`mod_log`、`Preset` 的位置（不导入），复制到临时目录并按差异表修正（§7）；把各包根目录、存根副本与副本里的 `mod/` 放到导入路径最前面；用 pylint 的 API 以 errors-only 模式运行，不读任何 rc 文件、不运行 `init-hook`、不加载插件、不保存结果。
- 结果写到配置指定的 JSON 文件；pylint 自身出错时其余结果保留，状态为 `partial`。

### 6.3 白名单

白名单是《Python 模块白名单》页面的 456 项（B），与一次机审实测中逐行导入的全部模块一致（游戏内都能导入，A）。这次实测里白名单之外的 `os` 没有被报，所以白名单不是机审强制的检查（A），白名单之外的导入只报警告。

- 模块 M 在表里、是表中某项的上级包（如 `mod.client`），或 `from M import n` 时 `M.n` 在表里，都算在表里。
- 开发者自定义的模块不查：相对导入；Python 2 的隐式相对导入（从导入它的文件所在目录能解析）；从任一导入根能解析的绝对导入（导入根为各包目录，包目录本身是 Python 包时还有它的上级目录）。

## 7. 差异表

机审环境的存根不是 PyPI `mc-netease-sdk` 的任何一个版本（A + B）。差异表按那次逐行导入白名单的机审返回反推（A），同一份数据既用来修正存根副本，又用来标记结果（`ReviewFinding.gap`，界面文案 `review.gaps.<id>`）。用最新版 `mc-netease-sdk` 加差异表，本地校准环境 `pylint 1.9.3 + astroid 1.6.5` 的结果与那次返回逐条一致（行、消息编号与原文）。

存根副本的修正：

1. 别名：副本里的 `mod/` 也加入导入路径，得到顶层的 `client`、`server`、`common`（白名单的相对写法）。
2. 删除机审环境解析不了的 13 个根：三端的 `component`、`mod.client.ui.controls`、`viewBinder`、`viewRequest`、`NativeScreenManager`、`CustomUIControlProxy`、`CustomUIScreenProxy`、`mod.common.system`、`mod.common.utils.timer`、`mod.server.blockEntityData`、`mod.server.gamePlay`。
3. 补成空模块的 15 个根：`singleton`、`mod.client.clientEvent`、`mod.client.ui.screenController`、`mod.server.serverEvent`、`mod.common.utils.colorUtil`、`mod.common` 下的 8 个类型模块（`EntityType` 等）、`mod.common.entity`（含 `entityconst`）、`Preset.Model.Blueprint`（含 2 个子模块）。
4. `mod_log` 补上 `engine_logger`。
5. `_md5`：Windows 的 Python 2.7 自带，机审环境（Linux）没有；导入它时照 pylint 的形态补一条 E0401。

结果的标记（相对写法与 `mod.` 写法相同）：

| ID               | 范围                                                                                                                                     | 建议写法                                         |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| `component`      | 三端的 `component` 整包                                                                                                                  | 用 `GetEngineCompFactory()` 创建组件，不直接导入 |
| `ui-controls`    | `mod.client.ui.controls`                                                                                                                 | 从界面节点取得控件，不直接导入                   |
| `view-binder`    | `viewBinder`、`viewRequest`、`NativeScreenManager`                                                                                       | `clientApi.GetViewBinderCls()` 等接口            |
| `missing-module` | 其余删除的根，以及白名单列出、公开存根与机审环境都解析不了的 `mod.client.ui.miniMapBaseScreen`、`builtin_modules`、`mod.builtin_modules` | 无，说明机审环境缺少这个模块                     |
| `md5`            | `_md5`                                                                                                                                   | 用 `hashlib`                                     |

只给 E0401、E0611 标记：E0401 取消息里的模块名，E0611 取“模块.名字”。

## 8. 结果与 IPC

- 结果（`ReviewResult`）：识别出的包与世界、上传包的文件数与大小、Python 阶段的状态与版本、按阶段排序的全部发现、`firstFailing`。
- 上次结果保存在存储根目录的 `review/<项目 ID>/last.json`（不进项目，随存储根目录迁移，[本地存储 §7](local-storage.md#7-存储根目录)）；内容无法识别时按没有结果处理。
- 通道：`review:state`（运行中的进度与上次结果）、`review:start`、`review:cancel`、`review:open-file`；事件 `review:progress`。
- MCP：`project_review`（风险为本机测试，调用 `review:start`）与 `project_review_result`（只读，调用 `review:state`），结果为结构化列表，按等级筛选、错误在前（[MCP 服务 §4](mcp.md)）。
- 失败码：`review_busy`、`review_cancelled`、`review_file_missing`，以及打包、解压与 Python 环境已有的失败码。

## 9. 测试

- `workspace-core`：各阶段的规则（内存中的包）、包的识别与路径映射、白名单与自定义模块、差异表、启动脚本的配置与输出、输出转成结果；`readPackageTree` 在临时目录上测试。
- 主进程：运行与上次结果、同一时间只运行一个与取消、打开文件的路径限制，以及启动脚本的运行参数、隔离目录、进度、失败码（假的启动脚本，不需要本机 Python）。
