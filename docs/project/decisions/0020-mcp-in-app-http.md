# ADR-0020 MCP 服务内置于桌面端，经本机 Streamable HTTP 提供

- 状态：已接受
- 日期：2026-11-26
- 决策者：项目所有者提出需求（平台、项目、开发测试、开发文档四类工具，一键写入主流 Agent，界面设置工具与权限）；方案由 Agent 规划，按工程规范实现

## 背景

1. 原计划是独立运行的 stdio MCP 服务，复用 `nemc-api` 与 `workspace-core`；`packages/mcp-server` 是占位。
2. 工具需要的状态都在桌面端主进程里：
   - 平台会话在 Electron 的会话分区里，Cookie 加密落盘（fuses）；
   - 项目登记在资源库里；
   - 运行中的测试实例与日志由 `testing` 模块跟踪。
     单独的 stdio 进程拿不到这些，只能另做一套登录与状态同步。
3. 打包后 `runAsNode` fuse 关闭，应用自己的可执行文件不能当作 Node 运行 stdio 桥；要求用户另装 Node 也不合适。
4. 主流 Agent（Claude Code、Codex、Cursor、VS Code、Windsurf、Gemini CLI、Cline、Kiro、Qoder、CodeBuddy 等）都原生支持 Streamable HTTP，并能在配置里带请求头（核对结果见 [MCP 服务 §5](../../architecture/mcp.md#5-agent-与-cli-接入)）。

## 决策

1. **服务在主进程里**：`modules/mcp` 在 `127.0.0.1` 上监听（默认端口 42619，可改），路径 `/mcp`，协议为 Streamable HTTP。默认关闭，由用户在“工具 › MCP 服务”中开启；Agent 使用期间工作台需要保持打开。
2. **协议层独立成包**：`packages/mcp-server` 只做 JSON-RPC 分派与 HTTP 传输，只依赖 Node 内置模块，不知道有哪些工具。不引入官方 SDK：本服务只需要 `initialize`、`ping`、`tools/list`、`tools/call` 与通知流，自己实现更小，也便于逐条检查安全行为。
3. **工具复用 IPC 路由**：工具经进程内的路由调用（`createRouteCaller`）完成工作，与界面走同一份参数校验与实现，输出与界面看到的相同，因此不含 Cookie、令牌与签名。工具自己再做一层整理：去掉 data: 图片、展示用的地址等不适合交给模型的字段。
4. **访问控制**：
   - 只监听回环地址；
   - Host 只认 `127.0.0.1` / `localhost` 加端口，防 DNS 重绑定；
   - 带 `Origin` 的请求一律拒绝（浏览器发起的跨源请求一定带它）；
   - 访问令牌经 `Authorization: Bearer` 校验，用 safeStorage 加密保存，只写进 Agent 的配置文件或复制到剪贴板，不进渲染进程、不进日志。
5. **权限**：每个工具“允许 / 询问 / 停用”三档，默认按风险给出（只读与本机测试为允许，修改本地与写入平台为询问）。
   - 平台写入工具与高风险受限工具（如 `mcdk_cli`、`project_delete`）默认只能询问或停用。
   - “询问”在主窗口弹窗确认，120 秒不答即拒绝。
   - 用户可在 MCP 设置页经 10 秒倒计时风险确认弹窗开启“强制解禁权限”（`unrestricted`），开启后解除全部受限工具的“允许”锁定并跳过主界面确认弹窗，全部风险由用户自行承担；关闭后立即恢复保护。
   - 停用的工具不出现在工具列表里；权限变化通过通知流推送 `tools/list_changed`。
6. **不提供的平台动作**：删除组件、改价、支付与保证金、成员管理不经 MCP 注册；其余平台写入、上传、自测、提审、上架与营销推广工具均按 `platform` 风险受限管理（[平台安全规则 §2](../../conventions/platform-safety.md#2-agent-开发期的网络规则)）。
7. **一键写入 Agent 配置**：工作台直接修改各 Agent 的用户级配置文件，只增删本服务的条目，其余内容原样保留：
   - JSON 含注释时不改写，提示手动添加；
   - Codex 的 TOML 只增删本服务的表。
     Claude Desktop 的配置文件只支持 stdio，写入的是工作台自带的桥（第 9 条）；Trae 与通义灵码没有公开用户级配置的位置，可以复制 HTTP 或 stdio 的通用配置手动添加。
8. **版本**：支持有 `initialize` 与会话的一代协议（2024-11-05 至 2025-11-25）。更新的无状态协议发来的探测请求回复 400，客户端会改用 `initialize`。
9. **stdio 桥**：只支持 stdio 的 Agent 启动工作台程序本身并带 `--mcp-stdio`，由它把标准输入输出转发到本机地址；工作台没开时代为回复并自动重连。不依赖用户安装的 Node.js，也不用打开 runAsNode fuse。评估过 mcp-remote、supergateway 与 Claude Desktop 扩展，见 [MCP 服务 §7](../../architecture/mcp.md#7-stdio-桥)。

## 后果

- 优点：
  - 平台账号、项目与运行中的游戏都直接可用；
  - 安全规则（只读输出、L3 门禁）与界面共用一处实现；
  - Agent 侧配置只是一个地址加一个请求头。
- 代价：
  - 工作台关闭时 Agent 连不上；
  - 端口冲突时要用户换端口；
  - 改端口或换令牌后要重新写入 Agent 配置（界面会标出“需要更新”）。
- `packages/mcp-server` 不再依赖 `nemc-api` 与 `workspace-core`，只做协议层。
- 以后要做命令行或 GitHub Action 时，可以复用这个协议层，再提供自己的工具与平台会话。
