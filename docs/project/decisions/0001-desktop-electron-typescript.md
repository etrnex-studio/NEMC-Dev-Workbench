# ADR-0001 桌面端采用 Electron + TypeScript

- 状态：已接受
- 日期：2026-11-24
- 决策者：项目所有者

## 背景

工作台需要四样能力：登录平台并长期保持会话；访问本地文件系统与 Git；打包模组；对外提供 MCP 服务。平台国内账号依赖 URS 网页登录组件，会话由 `S_INFO`、`P_INFO`、`NTES_SESS` 等 Cookie 组成，其中 `NTES_SESS` 为 HttpOnly，并会在请求中滑动续期。

## 备选

1. **Electron + TypeScript**：内置 Chromium，可直接承载官方登录页；Node 生态覆盖 MCP SDK、Git、zip。
2. **Tauri 2 + Rust**：安装包小、内存占用低。但从 WebView2 取 HttpOnly Cookie、实现 MCP 与 Git 都需要更多自研。
3. **Electron + Go 附带进程**：复用旧项目 `nemcctl`。但旧项目写链路从未验证成功，而且 Cookie 要在两个进程之间同步。

## 决策

采用 Electron + TypeScript，主进程负责所有网络、文件与会话访问。

## 后果

- 好处：
  - 登录可以由用户在真实的官方页面完成，无需粘贴 Cookie。
  - 请求与浏览器一致，Cookie 刷新由 Chromium 自动持久化。
  - 前后端使用同一种语言。
- 代价：
  - 安装包约 100 MB 以上。
  - 需要严格执行 Electron 安全基线（见 [架构总览 §5](../../architecture/overview.md#5-安全基线)）。
