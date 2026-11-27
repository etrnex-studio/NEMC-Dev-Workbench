# ADR-0004 仓库采用 pnpm monorepo

- 状态：已接受（MCP 服务的构建方式被 [ADR-0020](0020-mcp-in-app-http.md) 取代）
- 日期：2026-11-24
- 决策者：项目所有者

## 背景

平台接口与本地工程能力至少有两个使用方：桌面端主进程，以及第二阶段的 MCP 服务。之后还可能加一个 CLI 或 GitHub Action。

## 决策

使用 pnpm workspace：

```text
apps/desktop             Electron 应用
packages/shared          跨包类型、错误模型、脱敏
packages/nemc-api        平台接口客户端
packages/workspace-core  本地工程
packages/mcp-server      MCP 服务
tools/                   代码生成、品牌资源脚本
```

- 工作区包以 TypeScript 源码形式导出（`exports: ./src/index.ts`），由使用方的构建工具打包，不单独编译。
- MCP 服务需要独立运行时，届时再为它增加构建步骤。这一条被 [ADR-0020](0020-mcp-in-app-http.md) 取代：MCP 服务内置于桌面端主进程，`packages/mcp-server` 只做协议层，同样以源码形式导出。
- 桌面端的工作区依赖写在 `devDependencies` 中，由 electron-vite 打进产物，不进入 `node_modules` 外置列表。

## 后果

- 协议只实现一次。
- 依赖方向必须遵守 [架构总览 §3](../../architecture/overview.md#3-包与依赖方向)，不允许出现循环依赖。
