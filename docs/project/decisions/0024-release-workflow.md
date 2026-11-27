# ADR-0024 发布流程：手动触发、统一版本号、工作流提交版本后发布

- 状态：已接受
- 日期：2026-11-26
- 决策者：项目所有者（手动触发并填入版本号；全项目统一版本号；由工作流用 PAT 提交并推送版本号，之后跑 CI、发布 Release、打标签；目前只发行 Windows 版）；细节由 Agent 评估

## 背景

1. 根目录与 5 个工作区包各有一个 `package.json` 版本号，过去都停在 `0.0.0`。应用运行时的版本取自 `apps/desktop/package.json`。
2. 此前只有推送与 PR 时运行的 CI，发布要在本机打包、手动打标签、手动上传，步骤容易漏，版本号也可能与标签不一致。
3. 用 `GITHUB_TOKEN` 推送的提交不会触发其他工作流；`main` 开启分支保护时，它也无法推送。
4. 安装程序的 `appId` 决定能否覆盖升级，第一个公开安装包之后不能再改。原来的值含有个人用户名。

## 备选

1. **本机发布**：手动改版本号、打包、打标签、上传。依赖个人环境，步骤多。
2. **推送标签触发**：先在本机改版本号并打标签，推送后由工作流打包。版本号仍需手改，标签和版本号可能不一致。
3. **手动触发并填入版本号，由工作流完成全部步骤**（项目所有者提出）。

## 决策

1. **全仓库一个版本号**：`tools/release/set-version.ts` 写入全部 `package.json`；`pnpm check` 检查各处一致。
2. **Release 工作流**（`.github/workflows/release.yml`），只能在 `main` 上手动触发，输入版本号，步骤如下：
   1. 写入版本号，提交并用仓库机密 `RELEASE_TOKEN`（只授予本仓库 Contents 读写的 fine-grained PAT）推送到 `main`。提交信息带 `[skip ci]`。
   2. 以可复用工作流调用 CI，检查这个提交。
   3. electron-builder 打包 Windows 安装程序，按 `publish` 配置建草稿 Release 并上传（安装程序、`.blockmap` 与自动更新用的 `latest.yml`）。
   4. 发布草稿；发布时在这个提交上打 `vX.Y.Z` 标签。
3. **按所有者给的顺序先推送，再检查**。CI 失败时 `main` 上会留下版本号提交、没有 Release；修复后用同一个版本号重跑，版本号没变就不再提交。另一种顺序是检查通过后再推送，但要把提交在多个 job 之间传递，流程更复杂，所以不采用。
4. **只发布 Windows x64 安装程序**，不做代码签名（项目所有者 2026-11-27 决定）；应用内用 electron-updater 读取 Release 中的 `latest.yml` 自动更新，签名校验关闭。
   - 其他系统上应用仍应能启动和浏览。Windows 专有的功能（注册表、MC Studio、开发包、MCDK、Tracy 等）按“没有找到”的状态显示，不出错。
   - 不为其他系统另写实现或回退逻辑。
5. **`appId` 定为 `land.eternia.etrnex-studio.nemc-dev-workbench`**，主进程的 AppUserModelID 与它一致。
6. 上传交给 electron-builder 自带的 GitHub 发布，不自己写上传脚本；本地打包命令带 `--publish never`，只有发布流程的 `dist:release` 上传。

## 后果

- 发布只需要在 Actions 页面填一个版本号，标签、Release 与应用内显示的版本始终一致。
- `RELEASE_TOKEN` 到期或权限不足时第一步失败。分支保护需要允许这个令牌所属的账号绕过。
- 版本号提交由 `github-actions[bot]` 署名，出现在 `main` 的历史里。
- 安装程序没有签名：第一次从网页下载安装时会看到 SmartScreen 提示（README 写明操作），之后由应用下载的更新不会再提示。自动更新要求仓库与 Release 公开，见[发布流程 §5](../../dev/release.md#5-平台)。
