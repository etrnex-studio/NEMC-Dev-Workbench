# @workbench/mcp-server

MCP 协议层：JSON-RPC 方法分派、Streamable HTTP 传输，以及给只支持 stdio 的 Agent 用的桥。工具的定义、权限与执行由使用方（桌面端主进程的 `modules/mcp`）提供，本包不知道有哪些工具，也不依赖 Electron、平台客户端与界面。只依赖 Node 内置模块。

设计见 [MCP 服务](../../docs/architecture/mcp.md) 与 [ADR-0020](../../docs/project/decisions/0020-mcp-in-app-http.md)。

## 公开接口

| 接口              | 说明                                                                                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createMcpServer` | `initialize`（协商版本、记下客户端、返回使用说明）、`ping`、`tools/list`、`tools/call`；其他方法回复 method not found。工具列表与调用由参数注入                                   |
| `createMcpHttp`   | 给 `node:http` 用的处理函数：路径固定为 `MCP_PATH`（`/mcp`）；Host 只认 `127.0.0.1` / `localhost` 加端口；带 `Origin` 的请求拒绝；令牌经 `Authorization: Bearer` 比较（定长摘要） |
| `runStdioBridge`  | stdio 桥（见下）；命令行开关与环境变量为 `BRIDGE_FLAG`（`--mcp-stdio`）、`BRIDGE_URL_FLAG`（`--mcp-url=<地址>`）、`BRIDGE_TOKEN_ENV`（`NEMC_MCP_TOKEN`）                          |
| 结果              | `textResult`、`errorResult`（工具失败时 `isError`，说明交给模型）                                                                                                                 |
| 类型              | `ToolDescriptor`、`ToolResult`、`ToolContent`、`ToolAnnotations`、`ToolCall`、`McpServer`、`McpHttp`、`McpClient`、`SessionInfo`、`StdioBridgeOptions`；`PROTOCOL_VERSIONS`       |

## 传输的约定

- POST 一律直接回复 `application/json`（规范允许不用 SSE）；只有通知或应答时回复 202。早期协议的批量消息也接受。
- `initialize` 建立会话并在 `Mcp-Session-Id` 中返回；之后的请求缺少会话头回复 400，会话不存在回复 404（客户端据此重新初始化）。会话最多 32 个，超出时淘汰最久未用的。
- GET 打开通知流，只用来推送 `notifications/tools/list_changed`；DELETE 结束会话。
- 请求体上限 4 MB，超出回复 413 并断开。
- 没有通知流且 30 分钟没有请求的会话自动结束（有的客户端退出时不发 DELETE）。

## stdio 桥

`runStdioBridge` 把按行读到的 JSON-RPC 转发给本机服务（经 `bridge-upstream` 带令牌与会话头），回复与通知按行写回。服务连不上时代为回复 `initialize`（服务信息与说明由调用方给出）、工具列表为空，定时重连，连上后发 `notifications/tools/list_changed`；会话过期时用原来的参数重连并重发；令牌无效时回复说明、不再重连；客户端关闭输入时发 DELETE。桌面端的入口见 `apps/desktop/src/main/bootstrap-stdio.ts`。

## 测试

`pnpm --filter @workbench/mcp-server test`：分派（`server.test.ts`）、在本机随机端口上的 HTTP 行为（`http.test.ts`）与 stdio 桥（`stdio-bridge.test.ts`：在线转发、离线代答后自动连上、会话过期重发、令牌无效、无法解析的行）。
