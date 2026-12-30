# 编辑器平台：多编辑域 Agent 协同与 ACP 对话

> 状态：生效 · 更新：2026-12-28
>
> 总览与并发边界见 [编辑器平台](studio-editor.md)，组件清单见 [编辑器平台组件规范 §4](../ui/studio-editor-components.md#4-agent-协同面板)。

## 1. 统一多编辑域适配与作用域同步

- **窗口级常驻面板与动态代理**：编辑器窗口顶栏提供「Agent 协同」开关（模型动作栏 `ModelActionBarEndActions` 亦提供快捷入口），右侧挂载可拖拽调宽（`DockSplitter`）的 `AgentChatPanel`。
- **`createWindowAgentAdapter`**：位于 `agent/adapter/editor-agent-adapter.ts`，动态代理当前焦点页签的 `domain` getter、`supportsCheckpoint`、`supportsCapture`、`supportsDraft`、`supportsVisualDiff` 以及按 `tabId` 寻址的草稿与设计稿方法，涵盖 JSON UI 节点适配与 `ModelAnimAgentAdapter`（3D 骨骼/剪辑/DQS/离屏截屏与 Live vs Draft 缩略图对比）。
- **切域与同域生命周期**：`agent/session/use-agent-domain-sync.ts` 监听 `adapter.domain` 切换，在切域时安全中止进行中的流式回合、按域隔离历史并清理跨域瞬态附件与权限、重建新作用域 ACP 会话，同时切换对应域输入提示；切换/关闭同域标签页或收起再展开面板时保留草稿、引用上下文与热 CLI 连接不重置。

## 2. 多窗口会话隔离与精准寻址

- **消息与设计稿固化 `tabId`**：所有草稿应用/丢弃/对比、设计稿预览/删除/落地与节点跳转均按消息或设计稿固化的 `tabId` 精确寻址，避免误操作当前活跃页签。
- **分页窗口活跃对话占用表**：同项目分页至独立窗口时，主进程维护活跃对话占用表并广播 `agent-chat:history-changed`，新窗口自动避开已占用会话以新对话启动，避免双窗互相覆盖历史与竞争同一远端 `acpSessionId`；`agent-chat:event` 按窗口定向推送。

## 3. ACP 连接、权限策略与安全渲染

- **自动连接与脱敏历史**：本机 MCP 未运行时顶部提示并提供一键开启并重连；选定 CLI 自动连接并支持 `session/load` 续聊、流式正文/思考、模型/推理深度切换、`/` 斜杠命令补全与上下文用量指示；历史文件 `agent-chat-history.json` 全量脱敏，不落盘机密与大图二进制。
- **权限策略**：当 ACP CLI 原生提供 `mode` 配置项时统一以原生执行模式作为唯一权限入口（辅以客户端「完全放行」开关）；未提供时降级显示三档客户端鉴权策略（`auto_safe` 仅自动放行只读操作并拒绝回落到 `allow_always`）。
- **正文渲染与快捷键隔离**：正文采用 `markdown-it`（`html: false`）安全渲染，支持 `file:///` 文件跳转、UI 节点路径点击定位与安全外链，思考过程与工具调用默认折叠于定高滚动区；面板内划选文本与 `Ctrl+C` 不被画布快捷键拦截。

## 4. 视觉设计稿与图文草稿对比闭环

- **视觉设计稿**：支持内联设计稿卡片（`AgentMockupCard`，`iframe sandbox=""`）、顶栏设计稿快捷入口与大图审查弹窗（`AgentMockupViewerModal`：按所属 `tabId` 拉取 A/B 方案列表、`Ctrl+滚轮` 缩放与拖拽平移、像素网格/安全区参考、引用信息与安全告警侧栏、一键「按此稿生成 JSON UI 草稿」）。
- **上下文引用与草稿对比**：节点树支持拖拽重排/换父级与拖入对话区引用，开发资源抽屉支持拖拽或右键「发给 Agent」附入上下文；提供画布截屏/框选（`R`）、图文草稿提案前后对比弹窗（`AgentCanvasDiffModal` + `AgentCanvasDiffVisualStage`，支持卷帘/并排/像素差异与缩放平移，无视觉快照时降级显示结构差异与 `EmptyState`）与一键应用/丢弃/撤回。
