# 文档索引

> 状态：生效 · 更新：2026-12-03

| 目录                           | 内容                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | 读者          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| [project/](project/)           | [愿景与范围](project/vision.md)、[架构决策记录（ADR）](project/decisions/README.md)                                                                                                                                                                                                                                                                                                                                                                                                            | 所有人        |
| [architecture/](architecture/) | [架构总览](architecture/overview.md)（进程模型、IPC、安全基线）、[目录编排与模块边界](architecture/source-layout.md)、[项目模型](architecture/project-model.md)、[项目管理](architecture/project-management.md)、[开发测试](architecture/dev-testing.md)、[开发包](architecture/devpacks.md)、[模拟审查](architecture/review.md)、[编辑器平台](architecture/studio-editor.md)、[MCP 服务](architecture/mcp.md)、[开发文档](architecture/devdocs.md)、[本地存储](architecture/local-storage.md) | 开发者        |
| [conventions/](conventions/)   | [工程规范](conventions/engineering.md)、[Git 流程](conventions/git-workflow.md)、[文档规范](conventions/documentation.md)、[平台交互安全规则](conventions/platform-safety.md)                                                                                                                                                                                                                                                                                                                  | 开发者、Agent |
| [ui/](ui/)                     | [信息架构](ui/information-architecture.md)、[组件规范](ui/design-system.md)                                                                                                                                                                                                                                                                                                                                                                                                                    | 开发者、设计  |
| [dev/](dev/)                   | [开发环境搭建](dev/setup.md)、[GitHub 授权配置](dev/github-oauth.md)、[界面文本的复核与修改](dev/localization.md)、[发布流程](dev/release.md)                                                                                                                                                                                                                                                                                                                                                  | 开发者        |

内部文档（平台协议知识库与网页端审计、路线图与计划、评估与验证记录、本机环境）在 `docs/internal/`，只在维护者本机存在、不入库；对外文档不依赖它们，分级规则见 [文档规范 §1](conventions/documentation.md#1-文档分级与位置)。

## 术语表

| 术语               | 含义                                                                                                     |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| 平台 / 网页端      | 网易我的世界开发者平台网页应用（`mcdev.webapp.163.com`）                                                 |
| 组件 / item        | 平台上的一个上架资源。手机版分类为 `pe`（AddOn 主类型 `pri_type=2`），电脑版分类为 `comp`                |
| 渠道               | 手机版（PE）、电脑版（PC）、国际版                                                                       |
| 演示账号           | 登录页“使用演示数据体验”进入的账号，请求由内置的演示平台应答，不访问网络                                 |
| 资源库             | 用户选择的本地根目录，存放项目、构建产物、测试数据、下载的开发套件与缓存                                 |
| 本地项目           | 本机上的基岩版模组工程目录，默认是 Git 仓库，根目录有 `.mcwb/workbench.json`；可绑定一个或多个平台组件   |
| 绑定               | 本地项目与平台组件 ID 的对应关系，保存在项目的 `.mcwb/workbench.json`                                    |
| 关系               | 项目之间的前置依赖，见 [项目模型](architecture/project-model.md)                                         |
| 开发包             | 网易提供给开发者测试用的开发版游戏客户端，见 [开发包](architecture/devpacks.md)                          |
| MCDK               | 第三方开发工具 MCDevTool，工作台用它启动开发包做开发测试（ADR-0019）                                     |
| 测试存档           | 开发测试中的一个隔离会话：独享包目录与存档，可以同时运行多个，见 [开发测试](architecture/dev-testing.md) |
| res 记录           | 组件详情中的文件记录数组，每次更新都会追加                                                               |
| filepicker         | 平台文件上传服务：先取令牌，再以 multipart 上传，得到签名                                                |
| 提审 / 自测 / 上架 | 审核类动作，必须经过显式确认，见 [平台安全规则](conventions/platform-safety.md)                          |
| 会话分区           | Electron 持久化 session partition，每个平台账号一个，用于保存登录状态                                    |
| 证据等级           | 平台事实的可信度标记 A/B/C，见 [文档规范 §4](conventions/documentation.md#4-平台事实的证据等级)          |
