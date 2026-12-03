# 架构总览

> 状态：生效 · 更新：2026-12-03

## 1. 进程模型

```mermaid
flowchart LR
  subgraph Electron
    R["渲染进程<br/>Vue 3 + Naive UI<br/>sandbox，无 Node"] -- "invoke / handle<br/>window.workbench" --> P[preload<br/>contextBridge]
    P --> M["主进程<br/>网络 · 文件 · Git · 打包"]
    M --> L["登录窗口<br/>persist:nemc-account-*"]
  end
  M -- "session.fetch<br/>自动携带 Cookie" --> API[(mc-launcher.webapp.163.com)]
  M -- multipart --> FP[(pfp.ps.netease.com)]
  A["Agent"] -- "Streamable HTTP<br/>127.0.0.1 + 令牌" --> MCP["MCP 服务<br/>主进程 modules/mcp"]
  MCP -- "进程内调用 IPC 路由" --> M
  M --> Core["nemc-api / workspace-core / @etrnex-studio/jsonui-engine"]
  M -- "UtilityProcess" --> W["离线 JSON UI 渲染工作进程<br/>main/workers/editor-worker.ts"]
  M -- "ACP 子进程（无 shell）" --> ACP["本机 Agent CLI<br/>modules/agent-chat"]
```

| 进程     | 职责                                                | 禁止                                          |
| -------- | --------------------------------------------------- | --------------------------------------------- |
| 主进程   | 平台请求、会话、文件系统、Git、打包、日志、IPC 处理 | 阻塞事件循环的同步大文件操作                  |
| preload  | 通过 `contextBridge` 暴露窄接口 `window.workbench`  | 暴露 `ipcRenderer` 本身或 Node 模块           |
| 渲染进程 | 纯界面与交互状态                                    | 直接访问网络、文件或 Node；持有 Cookie 或令牌 |

另有三类由主进程打开的独立工具窗口（日志与调试、性能分析、多窗口编辑器 `#/tools/editor`，见[开发测试](dev-testing.md)与[编辑器平台](studio-editor.md)），加载同一个渲染入口。以 `--mcp-stdio` 启动时，程序不开窗口，只作为 MCP 的 stdio 桥（[MCP 服务 §7](mcp.md#7-stdio-桥)）。

## 2. 会话与平台请求

决策见 [ADR-0006](../project/decisions/0006-platform-login-embedded-window.md)。要点：

- 平台会话只存在于 Electron 持久分区中，每个账号一个分区（`persist:nemc-account-<本地 ID>`，支持多账号）。工作台自己不另存任何 Cookie 文件。
- `nemc-api` 的传输层不持有 Cookie，而是接收一个注入的 `fetch` 实现：
  - 真实账号注入 `session.fromPartition(...).fetch`；
  - 演示账号注入内置演示平台的 `fetch`（`@workbench/nemc-api/demo`，只在内存中应答，不访问网络）；
  - 单元测试注入 mock。
- MCP 工具在主进程内经同一批 IPC 路由调用，使用的也是当前账号的会话。
- 返回渲染进程的只有业务数据与会话状态（`active`、`checking`、`expired`、`restricted`、`unknown`；没有账号时为未登录）。

### 2.1 切换账号

主进程：

- 每个账号一个分区、一个带读缓存的客户端。切换账号时总是重新检查会话（已在检查中的除外），检查通过后丢弃该账号缓存的客户端。
- 内存里与账号有关的登记都记下登记时账号的平台键（`activeIdentity().platformKey`）：编辑页的上传凭证只给上传时的账号用，其他账号看来已失效；新建组件打包时的 UUID 设置在关联时账号不同就拒绝；推送前检查绑定属于当前账号（[项目模型 §6.2](project-model.md)）。
- MCP 的确认框显示发起时的账号；确认时账号已经切换，调用不执行。

渲染进程：

1. **外壳换页**：`AppShell` 监听当前账号，账号变化时把绑定上一个账号数据的子页面（网页端功能的编辑、详情、单组件数据、直接推送等）`router.replace` 回所属的列表页，判断规则是 `layouts/nav.ts` 的 `accountFallback`（与侧栏高亮共用 `navOwner`）。这些页面不拦截这次离开：直接推送进行中时不再询问，剩下的组件不再推送。
2. **留下的页面重新读取**：列表页、首页、项目页等按 `accountKey`（`session.view.activeId`）监听，先清空再读取（`useLoader().reset()` 后 `load()`）；缓存中的上架管理在再次进入时读取。未登录（`activeId` 为 `null`）时不发出平台请求，页面内显示未登录引导；自动加载的同类失败短时去重，不重复弹出提示。
3. **按代丢弃过期结果**：`useLoader` 只采用最后一次 `load` 的结果，`reset` 之前发出的请求回来时直接丢弃、不提示失败。跨页面的 store（`badges`、`item-briefs`、上架三级标签）在账号变化时清空，并丢弃之前发出的请求结果；自己维护异步状态的组合式函数用同样的计数。
4. **本地偏好按账号分键**：例如 `nw.analytics.<账号>.*`、`nw.listing.<账号>.query`；查询参数里属于上一个账号的 ID（例如问题与反馈的 `?continue=`、`?id=`）在切换时去掉。

## 3. 包与依赖方向

```text
apps/desktop (main)  ──► packages/nemc-api ──► packages/shared
        │                       ▲
        ├──────────► packages/workspace-core ──► packages/shared
        ├──────────► @etrnex-studio/jsonui-engine（独立 npm 包，离线 JSON UI 引擎）
        └──────────► packages/mcp-server（只有 Node 内置模块；工具在主进程的 modules/mcp）
apps/desktop (renderer) ──► 只依赖 src/shared 中的契约类型与 @workbench/shared
```

- 下层包不得导入上层包。`shared` 不依赖任何工作区包。
- 渲染进程不直接导入 `nemc-api`，确保网络访问只发生在主进程。
- 端点目录的生成物命名为 `*.gen.ts`，不手改，也不参与 lint。
- 目录级的编排与完整的依赖规则表见 [source-layout.md](source-layout.md)。

## 4. IPC 约定

- 通道按模块分区声明在 `apps/desktop/src/shared/ipc/areas/`，由 `contract.ts` 与 `channels.ts` 合并（[source-layout §3.1](source-layout.md#31-srcshared三端共享的契约)），命名格式为 `<域>:<动作>`，例如 `app:get-info`、`listing:detail`。
- 只使用 `ipcRenderer.invoke` / `ipcMain.handle` 的请求-响应模型。需要推送时，使用单独声明的事件通道。
- 主进程对渲染进程传入的参数做运行时校验，不信任渲染进程。
- 错误跨 IPC 时为 `Result` 的失败：`{ kind, message, code?, params? }`。`kind` 取值与 [工程规范 §8](../conventions/engineering.md#8-错误与结果) 的结果分类一致；界面按 `code` 显示本地化的说明，`params` 填入其中的可变部分。

## 5. 安全基线

- 所有应用窗口共用 `security.ts` 的网页偏好：`contextIsolation`、`sandbox`、关闭 `nodeIntegration`、`webSecurity`。
- 渲染页经自定义协议 `app://renderer/` 加载（`windows/app-protocol.ts`，启用 `codeCache: true` 复用 V8 字节码缓存），只读打包出的渲染目录，越界的地址一律 404；IPC 与导航只信任这个入口页（开发时为 dev server 的源）。
- CSP：只允许加载本地资源，`connect-src 'self'`，`object-src`、`base-uri`、`form-action` 为 `'none'`。
- 拦截 `window.open` 和页面跳转；外链只允许 `https:`，并交给系统浏览器打开。拒绝 `webview`。
- 权限请求与权限检查只放行写剪贴板。
- 打包后不保留默认菜单（其中有打开开发者工具的快捷键），macOS 只保留应用、编辑与窗口菜单。
- 打包时写入 Electron fuses（`electron-builder.yml`）：不能以 Node 方式运行，不接受 `NODE_OPTIONS` 与调试参数，Cookie 加密落盘，只从校验过完整性的 `app.asar` 加载代码，`file://` 不给额外权限。
- 登录窗口单独配置：独立分区，不挂 preload，只允许导航到平台和 URS 相关域名。
- 单实例锁。
- 机密（GitHub 令牌、MCP 访问令牌）经 `safeStorage` 加密保存，只在主进程使用，不进渲染进程与日志。
- MCP 服务（默认关闭）只监听 `127.0.0.1`：Host 只认回环地址加端口，带 `Origin` 的请求拒绝，请求须带访问令牌；平台写入与受限高风险工具默认每次在主窗口弹窗确认（含 4 个平台审核/上架工具，仅在用户主动经 10 秒冷静期开启“强制解禁权限”后才允许放开直接执行，详见 [平台安全规则 §2](../conventions/platform-safety.md#2-agent-开发期的网络规则)）。只支持 stdio 的 Agent 启动同一程序的 `--mcp-stdio` 桥，它只连本机回环地址、令牌经环境变量传入、不开窗口、用单独的数据目录（[MCP 服务](mcp.md)）。
- 子进程一律不经 shell、以参数数组运行，有超时与输出上限（`infra/process-runner.ts`）。
- 不启用 `remote` 模块。

## 6. 本地数据

完整的目录结构与清理规则见[本地存储](local-storage.md)。

| 数据                     | 位置                                                                      | 说明                                                                           |
| ------------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| 平台会话                 | Chromium 分区存储（`userData/Partitions/nemc-account-<本地 ID>`）         | 由 Electron 管理；打包后 Cookie 加密落盘（fuses）                              |
| 账号列表、应用设置       | `userData/accounts.json`、`userData/settings.json`                        | 账号只存本地 ID、显示名、渠道等与账号 ID 的哈希，不含 Cookie                   |
| 机密                     | `userData/secrets.json`                                                   | GitHub 令牌与 MCP 访问令牌，经 safeStorage 加密                                |
| MCP 服务、MCDK 设置      | `userData/mcp.json`（开关、端口、工具权限）、`userData/mcdk-options.json` | 不含令牌                                                                       |
| 编辑器 Agent 对话历史    | `userData/agent-chat-history.json`                                        | 按项目保存的轻量对话文本与工具摘要，写入前统一脱敏，不含机密与原始图片二进制   |
| 开发文档                 | `userData/cache/devdocs/`、`userData/devdocs-favorites.json`              | 缓存可随时清空                                                                 |
| 项目登记                 | 资源库 `index/projects.json`                                              | 只记项目位置，可从各项目目录重建                                               |
| 项目配置、关系与绑定     | 项目内的 `.mcwb/workbench.json`（随仓库提交）                             | 绑定只存平台组件 ID 与账号的加盐摘要，不存凭据（[项目模型](project-model.md)） |
| 测试数据、下载的开发套件 | 存储根目录（默认为资源库）的 `testing/`、`toolkits/`                      | 可在设置中迁移                                                                 |
| 日志                     | `userData/logs/`                                                          | 必须脱敏，见 [平台安全规则 §3](../conventions/platform-safety.md#3-敏感数据)   |
| 下载的应用更新           | `%LOCALAPPDATA%` 下 electron-updater 的缓存目录（`…-updater`）            | 只在下载更新后出现，由 electron-updater 管理                                   |

## 7. 审核门禁

审核类动作的风险分级与确认规则，见 [平台安全规则](../conventions/platform-safety.md)。实现上分两层：

1. **界面与主进程**：审核类动作与删除只在界面确认（或经 MCP 调用确认 / 强制解禁策略放行）后才经 IPC 调用；确认框只说明要执行的动作（[ADR-0012](../project/decisions/0012-client-scope-and-copy.md)）。主进程在 IPC 边界为这一次调用签发一次性审批凭证，绑定 `(渠道, 组件 ID, 动作)`（`modules/webapp/webapp.approve.ts`），`nemc-api` 领域服务自身不签发凭证。
2. **传输层**：`nemc-api` 按最终地址解码后的路径段识别 L3 请求：所有 `DELETE`，以及末段为提审、撤销、自测、加急、免审、上架（`online`、`appoint_online`）、催审（`remind`）、大厅商品删除（`delete_good`）与橱窗提交（`show-window/submit`、`appoint_submit`）等动作的非 GET 请求。凭证缺失、已用过或与请求的渠道/组件/动作不匹配时，在发出网络请求之前就拒绝；含编码分隔符或点段的路径一律拒绝。
