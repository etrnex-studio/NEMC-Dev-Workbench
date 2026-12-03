# ADR-0030：MCP 会话级分面暴露、双全局元工具与编辑域隔离

> 状态：已接受 · 日期：2026-12-03

## 背景

工作台内置 MCP 服务已登记超过 110 个工具，覆盖工作台状态、本地项目、离线 JSON UI 编辑器、MCDK 离箱调试、开发者平台、数据收益与开发文档 7 个分组。在单一 `/mcp` 端点全量暴露所有工具后出现两个问题：

1. 部分 ACP / CLI 客户端在单会话内存在工具数量或 Schema 声明预算上限，全量直出 110+ 工具时会静默裁剪体积较大的工具（如 `studio_ui_mutate`、`studio_ui_batch`、`studio_ui_design_preview`、`studio_ui_screenshot`）。
2. 编辑器内嵌 Agent 会话在进行单一编辑域设计时，携带近百个无关领域工具与冗长 `instructions`，既挤占上下文预算也增加误调风险，且随着未来多编辑域（JSON UI、VFX、Map 等）扩展，需要可靠的域切换工具卸载机制。

## 决策

1. **会话级 URL 查询参数分面暴露**：复用单一本机端口 `127.0.0.1:<port>/mcp`，在 `initialize` 时解析白名单查询参数 `mode`（`compact` / `full`）与 `scope`（逗号分隔的 `McpToolGroup`，最多 8 项）并固化在 `McpSessionState` 中；不同客户端与编辑器窗口并发连接互不干扰。令牌仍仅通过 `Authorization: Bearer` 请求头传递，禁止进入 URL。
2. **默认精简路由 + 全局双元工具**：
   - 外部客户端默认暴露模式为 `compact`（可在“工具 › Agent 工具”页切换为 `full` 兼容原生支持大工具集懒加载的宿主）。
   - `compact` 模式下，未指定 `scope` 时仅直出 `workbench_status`、`projects_list` 与 2 个系统元工具 `workbench_tools_discover`、`workbench_tool_invoke`；指定 `scope` 时直出对应分组全部未停用工具 + 2 个元工具（如 JSON UI 编辑器 `scope=studio_ui` 共 13 个工具）。
   - `workbench_tool_invoke` 禁止递归调用元工具本身，直接复用 `ToolHost` 唯一的权限、Zod 校验、主窗口确认弹窗与调用审计链路，审批与调用记录均展示真实目标工具名与风险等级。
3. **编辑域绑定与切域自动解绑**：
   - `agent-chat` 在 `connect` / `send` 全链路携带 `domain`，按编辑域映射注入对应的 `/mcp?mode=compact&scope=...` 端点（`jsonui` → `studio_ui`）。
   - `isReusableSession` 强制校验 `existing.domain === input.domain`；切域时直接淘汰旧 ACP 会话并以新作用域端点重建，不依赖客户端对 `tools/list_changed` 的热卸载兼容性。
4. **会话级动态 `instructions`**：`McpServerOptions.instructions` 支持按 `McpSessionState` 动态拼装，仅注入与当前会话模式和作用域相关的规则段落。

## 影响

- JSON UI 编辑器 ACP 会话的工具声明数量由 113 降至 13，`instructions` 长度压缩约 70%，彻底规避 CLI 工具上限裁剪。
- 未来新增编辑域只需在 `DOMAIN_MCP_SCOPES` 中登记对应 `McpToolGroup` 即可自动获得直出与切域卸载能力。
- 现有 `full` 模式与所有权限/审批/审计规则完全保留，旧版 `userData/mcp.json` 自动回落到 `exposureMode: 'compact'`。
