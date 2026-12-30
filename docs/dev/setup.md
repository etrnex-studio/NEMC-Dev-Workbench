# 开发环境搭建

> 状态：生效 · 更新：2026-12-28

## 1. 运行时

| 工具 | 版本                                | 说明                                                                        |
| ---- | ----------------------------------- | --------------------------------------------------------------------------- |
| Node | 26 LTS（`engines` 要求 `>=26.0.0`） | 安装版或便携版均可                                                          |
| pnpm | 12.23.0                             | 安装在 Node 26 的环境中；版本由 `package.json` 的 `packageManager` 字段固定 |
| Git  | 2.50+                               | 在系统 PATH 中；工作台的版本控制功能同样使用系统 Git（ADR-0015）            |

开发与打包以 Windows 为主：CI 在 Windows 上运行，开发测试与开发包只支持 Windows。`apps/desktop` 刻意将 `@types/node` 固定在 `^24`（根目录工具链使用 `^26`），以对齐 Electron 45 内置的 Node 24 运行时，避免主进程与预加载脚本误用 Node 26 新增 API。

### 让当前终端使用 Node 26

Node 26 便携版不在系统 PATH 中时，先把它加入当前终端的 PATH。PowerShell：

```powershell
$env:Path = "<Node 26 目录>;$env:Path"
```

Git Bash（盘符写成 `/d/` 这种形式）：

```bash
export PATH="/<盘符>/<Node 26 目录>:$PATH"
```

想长期生效，可以把该目录加到用户 PATH 的最前面。这样做会让其他项目也改用 Node 26，请自行权衡。

## 2. 安装依赖

npm 源按本机配置即可。Electron 二进制默认从 GitHub 下载，国内网络建议改用 npmmirror：

```powershell
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
pnpm install
```

pnpm 12 的两项供应链保护：

- **minimumReleaseAge**：拒绝发布时间太短的版本。遇到 `ERR_PNPM_...minimumReleaseAge` 时，等待一段时间，或者换一个稍旧的版本；**不要**在 `pnpm-workspace.yaml` 中添加豁免。
- **allowBuilds**：依赖要运行安装脚本，必须先经过审批。新增此类依赖时，执行 `pnpm approve-builds <包名>`，并在 PR 中说明理由。

Electron 二进制没有下载成功时，检查 `apps/desktop/node_modules/electron/dist/electron.exe` 是否存在。不存在就执行：

```powershell
pnpm --filter @workbench/desktop rebuild electron
```

## 3. 常用命令

| 命令                                        | 作用                                                                                       |
| ------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `pnpm dev`                                  | 启动桌面端开发模式（热更新）                                                               |
| `pnpm check`                                | 提交前的完整检查，包含的步骤见 [工程规范 §13](../conventions/engineering.md#13-提交前检查) |
| `pnpm typecheck` / `pnpm test`              | 只做类型检查 / 只跑单元测试                                                                |
| `pnpm build`                                | 构建全部包，同时检查第三方许可白名单                                                       |
| `pnpm codegen`                              | 根据 `catalog.json` 重新生成端点代码                                                       |
| `pnpm coverage:endpoints`                   | 重新生成端点覆盖统计（`packages/nemc-api/endpoint-coverage.md`）                           |
| `pnpm deps:check`                           | 只检查依赖规则                                                                             |
| `pnpm knip`                                 | 只检查未使用的文件、导出与依赖                                                             |
| `pnpm lint:fix` / `pnpm format`             | 自动修复                                                                                   |
| `pnpm --filter @workbench/desktop dist:dir` | 本地打包成目录，不生成安装器                                                               |
| `pnpm --filter @workbench/desktop dist:win` | 生成 Windows NSIS 安装器                                                                   |
| `pnpm brand:icon`                           | 重新生成应用图标（设计数据在 `tools/brand/icon-design.ts`）                                |

不登录真实账号也能体验大部分页面：登录页的“使用演示数据体验”进入演示账号，请求由内置的演示平台应答，不访问网络。测试流程见 [工程规范 §11](../conventions/engineering.md#11-测试)。

## 4. 编辑器

VS Code 打开仓库后，安装推荐扩展（`.vscode/extensions.json`）：Vue - Official、ESLint、Prettier、EditorConfig。

## 5. 排障

| 现象                                           | 处理                                                                                             |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `pnpm` 找不到                                  | 当前终端没有切换到 Node 26，见 §1                                                                |
| 构建时报 `engines` 不匹配                      | 当前终端的 Node 低于 26，见 §1                                                                   |
| electron-builder 下载 NSIS 或 winCodeSign 失败 | 设置 `ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/` |
| 测试时启动的应用窗口没有出现                   | 先关闭已打开的工作台再试                                                                         |
