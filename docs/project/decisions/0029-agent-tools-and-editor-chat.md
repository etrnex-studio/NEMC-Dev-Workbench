# ADR-0029 Agent 工具页、本机 CLI 登记与编辑器动态设计工具

- 状态：已接受
- 日期：2026-12-02
- 决策者：项目所有者确认将「MCP 服务」升级为「Agent 工具」，纳入本机 CLI（含 Antigravity CLI）的统一探测与标记，并在 MCP 工具中单开「编辑器 · UI 设计」分类为后续全编辑器共享的 Agent 对话架构打底；方案由 Agent 细化并分阶段实现

## 背景

1. 工作台已内置本机 Streamable HTTP MCP 服务（[ADR-0020](0020-mcp-in-app-http.md)）与多窗口离线编辑器平台（[ADR-0028](0028-studio-editor-platform.md)）。
2. 随着编辑器引入 Agent 协同设计需求，仅靠「MCP 服务」这一单一命名无法涵盖“MCP 配置写入 + 本机 CLI 登记选择 + 编辑器内建对话协同”的整体能力。
3. 用户侧已安装并付费订阅了 Claude Code、Codex、Gemini CLI、Antigravity CLI（`agy`）等本机 Agent CLI，希望在工作台统一完成 MCP 配置写入与 CLI 标记，后续在编辑器内直接选择已标记的 CLI 对话，同时让 JSON UI 编辑器及未来的特效、地图、脚本编辑器复用同一套协同架构。
4. 直接改写磁盘文件会与编辑器未保存的内存缓冲与撤销栈冲突，且缺少实时画布回显与安全回滚能力。

## 决策

1. **信息架构更名（「MCP 服务」→「Agent 工具」）**：
   - 侧栏 `工具` 分组下的入口更名为「Agent 工具」（页面标题与面包屑同步更新）；
   - 原「MCP 本地服务」收拢为页面内的服务板块，内部模块路由与存储路径（`userData/mcp.json`）保持兼容平滑升级。
2. **MCP 配置写入与本机 CLI 登记合一**：
   - 在 Agent 接入卡片中区分「支持 CLI 对话 + MCP」与「仅 MCP 宿主」两类能力；
   - 首批纳入 CLI 支持名单的 Agent 包括：原生 ACP（Gemini CLI `gemini --acp`、GitHub Copilot CLI `copilot --acp`、OpenCode `opencode acp`、Cursor Agent CLI `cursor-agent acp`、CodeBuddy CLI `codebuddy --acp`）、官方 ACP 桥接（Claude Code `@agentclientprotocol/claude-agent-acp`、Codex `@agentclientprotocol/codex-acp`）以及 Antigravity CLI（`agy`）；
   - 对 CLI 类目提供可执行文件探测（`PATH` 与常见安装目录，不经 shell 执行）、版本探测、自定义可执行路径、一键「写入 MCP 并启用 CLI」以及编辑器默认 CLI 标记，配置持久化保存在 `userData/mcp.json`。
3. **MCP 工具单开「编辑器 · UI 设计」分类（`studio_ui`）**：
   - 在 `MCP_TOOL_GROUPS` 中新增独立分组 `studio_ui`，界面展示为「编辑器 · UI 设计」，便于用户按分组精细控制权限；
   - 工具全部经 `studio-editor:*` 主进程 IPC 路由调用，操作编辑器内存会话（不绕过撤销栈与 JSONC 注释保留写回），覆盖会话发现、打开文件、场景与诊断检查、离线画布 PNG 截图、单步修改、原子批量事务、命名检查点与一键回滚、撤销重做以及显式保存写盘。
4. **内存态优先与实时画布回显**：
   - `studio_ui_mutate`、`studio_ui_batch`、`studio_ui_checkpoint`、`studio_ui_undo` 归类为 `local` 风险（仅改内存会话、可随时撤销或回滚，不直接落盘），`studio_ui_save` 归类为 `write` 风险（落盘默认询问确认）；
   - 所有经由 MCP 触发的内存会话改动通过 `studio-editor:scene-changed` 事件实时推送到对应编辑器窗口，刷新画布与节点树并对变动节点展示短暂高亮脉冲。
5. **统一采用官方 `@agentclientprotocol/sdk`（ACP）作为全编辑器共享协同底座**：
   - 工作台仅维护一套官方 ACP TypeScript Client（`main/modules/agent-chat` + `main/infra/acp-process.ts`，Apache-2.0 许可），通过 `ndJsonStream` 与 `client()` 驱动全部原生 ACP 与官方 ACP 桥接 CLI，并在 `session/new` 中自动注入本机 NEMC Workbench HTTP MCP 服务；
   - 渲染进程通过 `EditorAgentAdapter` 抽象各编辑域上下文与 `@` 提及能力，由单一通用可停靠 `AgentChatPanel` 承载流式思考/正文/工具调用、内联 ACP 权限确认与每轮自动检查点一键回滚，天然服务于 JSON UI 及后续特效、地图、脚本编辑器，且安全审批与平台红线不降级。

## 后果

- 优点：
  - 用户只需在「Agent 工具」页一次配置即可同时打通 MCP 与编辑器可用 CLI；
  - 编辑器内存会话工具提供原子批量事务、检查点回滚与离线 PNG 截图，兼顾效率、视觉闭环与可逆性；
  - 「编辑器 · UI 设计」独立分组使权限颗粒度清晰，后续扩展其他编辑域可沿用相同分组模式。
- 代价：
  - `userData/mcp.json` 新增 `cli` 偏好段（通过 schema 默认值向后兼容旧文件）；
  - Windows 下 npm `.cmd` 封装脚本需谨慎处理非 shell 探测，部分环境下仅能探测到路径而无法直接读取版本号。
