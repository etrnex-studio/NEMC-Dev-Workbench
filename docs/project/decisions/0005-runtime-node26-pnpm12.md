# ADR-0005 开发运行时 Node 26 LTS + pnpm 12

- 状态：已接受
- 日期：2026-11-24
- 决策者：项目所有者

## 背景

Node 23 已停止维护，ESLint 10、Vitest 5 的 `engines` 声明不再包含它。

## 决策

- 开发工具链使用 Node 26 LTS（当前为 26.13.1），从 nodejs.org 获取并用官方 SHASUMS256 校验。可以使用便携版，不必改动系统已有的 Node 与 PATH。
- 包管理器使用 pnpm 12.23.0，通过 `package.json` 的 `packageManager` 字段固定。
- 根 `engines.node` 设为 `>=26.0.0`。
- 应用运行时以 Electron 内置的 Node 为准：Electron 45.4.1 内置 Node 24.22.3。因此桌面端的 `@types/node` 使用 24.x。

## 供应链策略

pnpm 12 默认开启两项保护，本项目保留默认值：

- `minimumReleaseAge`：拒绝发布时间太短的新版本。不在 `pnpm-workspace.yaml` 中添加豁免；需要最新补丁时，等到它满足最短发布时长。
- 依赖构建脚本白名单：在 `pnpm-workspace.yaml` 的 `allowBuilds` 中逐个审批。目前只允许 `electron`（下载二进制）；`electron-winstaller` 已拒绝，因为我们使用 NSIS，不使用 Squirrel。

## 后果

- 新机器需要按 [开发环境搭建](../../dev/setup.md) 准备 Node 26。
- CI 使用 `actions/setup-node` 安装 Node 26，并跳过 Electron 二进制下载。
