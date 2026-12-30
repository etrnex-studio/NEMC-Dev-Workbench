# AGENTS.md —— Agent 协作入口

> 状态：生效 · 更新：2026-12-28

本文是所有 Agent（Claude Code、Codex 等）的仓库级入口。默认先掌握本文硬规则，再按当前任务查阅对应文档，不必每次通读全仓文档。

### 按任务阅读路由

| 当前任务                                          | 必读文档                                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 了解项目定位、范围与历史决策                      | [项目愿景](docs/project/vision.md)、[ADR 索引](docs/project/decisions/README.md)                                                                 |
| 编写或重构代码、调整目录与 IPC                    | [架构总览](docs/architecture/overview.md)、[目录编排与模块边界](docs/architecture/source-layout.md)、[工程规范](docs/conventions/engineering.md) |
| 涉及平台接口、上传、登录或审核动作                | [平台安全规则](docs/conventions/platform-safety.md)（**必读**）                                                                                  |
| 修改工作台通用界面与主题                          | [组件规范](docs/ui/design-system.md)、[信息架构](docs/ui/information-architecture.md)                                                            |
| 修改编辑器平台（JSON UI / 模型动画 / Agent 面板） | [编辑器平台](docs/architecture/studio-editor.md)、[编辑器组件规范](docs/ui/studio-editor-components.md)                                          |
| 涉及本地项目、开发测试、开发包、审查、MCP 或插件  | 按域查阅 [文档索引](docs/README.md) 对应篇目                                                                                                     |
| 更新文档、Git 提交或配置本地环境                  | [文档规范](docs/conventions/documentation.md)、[Git 流程](docs/conventions/git-workflow.md)、[开发环境搭建](docs/dev/setup.md)                   |

本机存在 `docs/internal/` 时（维护者本机，不入库），先读 `docs/internal/README.md` 与 `docs/internal/agents.local.md`：前者是内部文档的索引（平台协议知识库、路线图与计划、评估与验证记录、本机环境），后者是本机的补充规则。

## 硬规则

### 平台与网络

- 未经用户**当轮**明确授权，Agent 不得访问开发者平台（`*.webapp.163.com`、`*.ps.netease.com` 等）的任何接口或页面。静态分析与本地 mock 不受此限。
- 获得授权后仍优先只读。上传、保存、删除，以及任何审核类动作（提审、撤销、自测、加急、免审、上架、定时上架等），都必须针对具体动作单独确认。
- 不绕过验证码、设备指纹、风控、频率限制或访问控制。
- MCDK 特许：允许调用 MCDK（`GitHub-Zero123/MCDevTool`）的全部功能，包括它对本机开发包进程的注入式多开（[ADR-0019](docs/project/decisions/0019-mcdk-exemption.md)）。特许不改变其他红线：不编写新的绕过客户端保护的手段，不复现令牌与签名，不传 `dc_*` 参数。其他第三方工具需另写 ADR 批准。

### 敏感数据

- Cookie、令牌、上传签名、账号标识、真实组件 ID 一律视为敏感：不得写进仓库、日志、测试夹具、文档或聊天输出。
- 禁止读取、搜索、打印、复制任何 `.env` 或 `.env.*` 文件，包括参考项目中的。只允许读取 `.env.example`。
- 例外：用户明确授权某个具体文件用于只读测试时，只能在运行时读取，不打印值，不复制到仓库内；必要的副本只能放在不入库的位置（例如应用自己的会话分区），测试结束后清理。
- 启动应用做自动化测试（冒烟测试、截图）时，使用独立的临时数据目录（`--user-data-dir`），不碰真实账号（[工程规范 §11](docs/conventions/engineering.md#11-测试)）。

### 参考资料

- 参考资料（旧项目、网页静态镜像等）**只读**：可以检索其中的结论，但不得把网页的压缩 bundle、字体、图片或 CSS 复制进本仓库。
- 平台事实写进文档时必须标注证据等级，见 [文档规范 §4](docs/conventions/documentation.md#4-平台事实的证据等级)。

### 界面文案与版式

- 工作台不陈述或解释平台运营规则：不显示平台下发的说明、规则与公告条，也不写死期限、次数、比例、金额、审核标准、处罚等规则；确认框只说明要执行的动作。格式校验、平台错误原文、动态状态与用户主动打开的平台内容（原样显示并可在浏览器打开）不受限。详见 [ADR-0012](docs/project/decisions/0012-client-scope-and-copy.md)；模拟审查（本地模拟机审）的例外见 [ADR-0025](docs/project/decisions/0025-machine-review-simulation.md)。
- 首页、上架管理、编辑页等核心页面的版式以 [组件规范](docs/ui/design-system.md)、[信息架构](docs/ui/information-architecture.md) 与现有实现为准，不为还原网页端而偏离。
- 涉及界面改动时，必须自行填入真实及极端模拟数据（超长标题、长路径、多列表格、深浅主题、窄/宽视口等）完成单元测试与实渲染截图核对，确认无文字超界、控件重叠或对比度不足后再交付（[工程规范 §11](docs/conventions/engineering.md#11-测试)）。

### 交付

- 修改行为、目录或接口认知时，在同一次变更中同步更新 `docs/`。对外文档写当前事实；本机路径、验证流水、计划与评估只写进 `docs/internal/`（[文档规范 §1–§2](docs/conventions/documentation.md)）。
- 不自动提交：完成后先交付 review，用户确认后再提交；不提交时在输出末尾提示「因工程规范要求，本轮不会直接提交，请 review 后提交」。提交信息不署名 Claude、不放 Claude 相关链接。详见 [Git 流程 §2、§4](docs/conventions/git-workflow.md)。
- 注释和代码字符串中不写里程碑编号、会话轮次、"待验证"这类指向计划或会话的内容，见[工程规范 §1「注释」](docs/conventions/engineering.md#注释)。
- 准备正式发布（打 1.0 标签）之前，必须按[路线图的"正式发布前必办"](docs/internal/roadmap.md#正式发布前必办)逐项提醒用户。本项目的许可证为 MIT（根目录 `LICENSE`）。
- 架构、UI 方向与项目目标的变更由项目所有者决定：先写 ADR 提议，确认后再实现。

## 常用命令

```bash
pnpm install
pnpm dev          # 桌面端开发模式
pnpm check        # 提交前必跑：lint、注释/禁用词/文档/豁免体检、格式、版本、类型、代码生成与端点覆盖、依赖边界、未使用代码、测试
pnpm build        # 构建全部包（同时检查第三方许可白名单）
pnpm --filter @workbench/desktop dist:dir   # 本地打包（不生成安装器）
```

Node 26 与 pnpm 12 的准备见 [开发环境搭建](docs/dev/setup.md)。
