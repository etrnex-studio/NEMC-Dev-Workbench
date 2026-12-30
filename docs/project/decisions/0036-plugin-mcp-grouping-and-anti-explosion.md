# ADR-0036：插件 MCP 分组契约、命名空间作用域与防工具爆炸

> 状态：已接受 · 日期：2026-12-30

## 背景

[ADR-0030](0030-mcp-scoped-routing.md) 引入会话级 `mode/scope` 分面暴露与双元工具，[ADR-0033](0033-plugin-system.md) 将第三方与本地插件动态工具统一收归 `group: 'plugins'` 并强制默认停用。随着多插件并行启用，单层扁平的 `plugins` 分组面临三类扩展性问题：

1. **工具数量与上下文爆炸**：当多个插件各自注册十余个 MCP 工具时，裸 `?scope=plugins` 或扁平的 `workbench_tools_discover({ group: 'plugins' })` 会一次性倾倒全部插件工具，挤占模型上下文甚至触发外部客户端的工具数量上限。
2. **信任边界与组织粒度缺失**：不同来源与信任等级（`official`、`verified`、`community`、`local`、`dev-dir`）的插件混排在单一 `plugins` 列表下，用户难以按插件维度单独审阅授权，也无法在单个大型插件内部按功能子域折叠管理。
3. **契约护栏缺失**：`plugin.json` 原先未约束单个插件声明的 MCP 工具总数、核心入口数量、子分组结构及编辑器域可引用的作用域边界，存在清单膨胀或跨插件作用域越权声明隐患。

## 备选

- **方案 A：仅在 UI 侧按工具名前缀解析插件分组，协议层保持扁平**。无法解决裸 `scope=plugins` 与 `workbench_tools_discover` 的上下文爆炸问题，且无法由插件作者声明功能子分组与核心工具分级。
- **方案 B：升级 `PLUGIN_SCHEMA_VERSION = 2` 强制迁移全部插件清单**。会破坏已有 `schemaVersion: 1` 插件包的向前兼容性，收益与改造成本不成正比。
- **方案 C（采纳）：保持 `PLUGIN_SCHEMA_VERSION = 1`，将契约升级至 `1.2.0`**，以可选字段提供子分组、工具分级与自限作用域护栏，并在宿主侧只读注入归属元数据、在协议层提供命名空间作用域、裸 `scope=plugins` 核心上限与两步目录发现。

## 决策

1. **向后兼容的契约扩展（`@workbench/plugin-contract` `1.2.0`）**：
   - `PLUGIN_CONTRACT_VERSION` 升级至 `'1.2.0'`，`PLUGIN_SCHEMA_VERSION` 保持 `1`，存量 `^1.0.0` / `^1.1.0` 插件无需改动即可正常加载。
   - `contributes.mcpToolGroups`（可选，最多 `8` 项）：`id` 须匹配 `/^[a-z0-9][a-z0-9_-]{0,31}$/`（禁止 `:`、`,`、`..`、大写及 `_` 开头，避免与内部回退键 `__other__` 冲突），`title` 1–40 字符无控制字符，可选 `description` ≤ 160 字符。
   - `contributes.mcpTools`（可选，最多 `32` 项，插件内 `name` 唯一）：新增可选 `group`（必须引用已声明的 `mcpToolGroups.id`，禁止悬空分组）与 `tier`（`'core' | 'extended'`，缺省 `'extended'`；单插件最多标记 `4` 个 `'core'` 工具）。
   - `contributes.editor.domains[].mcpScopes`（可选，最多 `4` 项去重）：仅允许 `plugin:<selfId>` 或 `plugin:<selfId>:<declaredGroupId>`，硬拒绝内置分组（如 `platform`、`plugins`）与跨插件作用域。
2. **宿主只读归属注入与权限键不变性**：
   - `McpToolView` 与内部 `McpTool` 新增由宿主从持久化 `PersistedPluginRecord` 与已校验 `PluginManifest` 只读注入的归属字段（`pluginId`、`pluginName`、`pluginTrustLevel`、`pluginSourceKind`、`pluginHasGroups`、`pluginGroupId`、`pluginGroupTitle`、`pluginGroupDescription`、`pluginGroupOrder`、`pluginTier`），插件运行时 RPC 不可伪造。
   - `userData/mcp.json` 权限键继续锁定为规范化完整工具名 `plugin_<sanitizedPluginId>_<toolName>`：插件升级增删子分组或迁移工具归属不改变既有 `allow / ask / deny` 授权，未授权工具在任何风险等级及 `unrestricted: true` 下默认仍为 `deny`。
   - 权限管理界面以“单个插件”为最高授权边界，不提供跨插件批量允许或询问入口。
3. **命名空间作用域与裸 `scope=plugins` 核心上限**：
   - `McpScopeToken` 扩展为 `McpToolGroup | plugin:<pluginId> | plugin:<pluginId>:<groupId>`（单会话最多 `8` 项去重，非法令牌静默忽略）。
   - `compact` 模式下无 `scope` 仍仅直出 `workbench_status`、`projects_list` 与双元工具；指定 `plugin:<id>` 或 `plugin:<id>:<group>` 时精确直出该插件或子分组的已启用工具。
   - 裸 `scope=plugins` 在匹配到的已启用插件工具总数 `≤ 16` 时全部直出以兼容旧版插件；超过 `16` 时仅直出 `pluginTier === 'core'` 的工具并截断至最多 `16` 项。
   - `instructionsForSession` 将任意 `plugin:*` 作用域去重映射至 `plugins` 说明段落，避免重复或缺失。
4. **目录摘要 + 按插件下钻的 `workbench_tools_discover`**：
   - 扩展入参 `plugin`、`subGroup`（须搭配 `plugin`；未归组工具传 `__other__`）、`limit`（1–50，默认 25）与 `cursor`（非负整数偏移）。
   - 当调用 `group: 'plugins'` 且未提供 `plugin` 与 `query` 时，返回 `mode: 'plugin_catalog'` 按插件聚合的目录摘要（仅统计非 `deny` 工具，不倾倒扁平工具行，支持分页）；再按 `plugin` / `subGroup` 或 `query` 下钻检索并分页，最后用 `detail` 读取完整 Schema 并经 `workbench_tool_invoke` 走原有权限与审批管线。

## 影响

- 多插件场景下 `compact` 会话与 `discover` 始终保持 $O(1)$ 工具与摘要体积，避免客户端截断；旧版未声明分组或分级的插件 100% 兼容。
- 编辑器域 `mcpScopes` 安全边界已在 `1.2.0` 契约中固化，后续接入插件编辑域自动切域时无需再次提升契约版本。
- `docs/architecture/mcp.md`、`docs/architecture/plugins.md` 与 `packages/plugin-contract/README.md` 同步更新为当前规范。
