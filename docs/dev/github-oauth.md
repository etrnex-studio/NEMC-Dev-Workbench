# GitHub 授权配置

> 状态：生效 · 更新：2026-11-26

工作台用 OAuth App 的设备码流程登录 GitHub（[ADR-0016](../project/decisions/0016-github-device-flow.md)）。OAuth App 由项目所有者创建，工作台只需要它的 client ID，不需要 client secret。

## 1. 创建 OAuth App

1. 打开 GitHub → 右上角头像 → **Settings** → 左侧最下方 **Developer settings** → **OAuth Apps** → **New OAuth App**（以组织名义发布时，在组织的 Settings → Developer settings 中创建）。
2. 填写：

   | 字段                       | 填写                                                                  |
   | -------------------------- | --------------------------------------------------------------------- |
   | Application name           | `NEMC Workbench`（用户授权时看到的名称）                              |
   | Homepage URL               | 项目主页或仓库地址，例如 `https://github.com/<你>/NEMC_Dev_Workbench` |
   | Application description    | 可选，例如“我的世界中国版基岩版模组开发工作台”                        |
   | Authorization callback URL | 必填但设备码流程用不到，填 `http://127.0.0.1/` 即可                   |

3. **勾选 “Enable Device Flow”**（不勾选时授权会返回 `device_flow_disabled`）。
4. 点 **Register application**，在应用页面复制 **Client ID**（形如 `Ov23li…`）。**不需要**生成 client secret。
5. 可选：上传应用图标，授权页会显示。

## 2. 交给工作台

client ID 不是机密。项目的 OAuth App 的 client ID 写在随仓库提交的 `apps/desktop/app.config.json`（`github.clientId`），构建时注入主进程，其他贡献者拉取代码后即可测试登录；不写在代码里，方便替换。

- **换用自己的 OAuth App（可选）**：设置同名环境变量 `MAIN_VITE_GITHUB_CLIENT_ID` 即可覆盖配置文件，例如在 `apps/desktop/` 下新建 `.env.local`（已被 `.gitignore` 忽略，不要提交），写入一行：

  ```text
  MAIN_VITE_GITHUB_CLIENT_ID=<你的 Client ID>
  ```

  重启 `pnpm dev` 后生效。

- **发布构建**：默认使用配置文件中的 client ID；需要不同的应用时在 CI 中设置同名变量。
- 配置文件与环境变量都为空时，设置页的 GitHub 卡片显示“此构建未配置 GitHub 应用”，不会发出任何请求。

## 3. 授权的权限

工作台申请的范围：`repo`（读写公开与私有仓库）、`workflow`（修改 Actions 工作流文件）、`read:org`（列出所属组织与其中的仓库）、`read:user` 与 `user:email`（显示账号与提交邮箱）。范围写在 `apps/desktop/src/main/modules/github/github.scopes.ts`，调整后用户需要重新授权。

## 4. 用户侧的登录与退出

- 设置 → 版本控制 → 远程仓库 → “登录 GitHub”：工作台显示一个 8 位用户码并打开 `https://github.com/login/device`，用户在浏览器中输入用户码并确认授权；工作台自动完成登录。
- 退出登录只删除本机保存的令牌。要彻底吊销，在 GitHub → Settings → Applications → Authorized OAuth Apps 中撤销 `NEMC Workbench`。

## 5. 令牌过期与刷新

GitHub 自 2026 年 8 月起允许 OAuth App 使用会过期的令牌，新建的 OAuth App 默认开启（OAuth App 设置的 Optional features）。要点（GitHub 文档 Authorizing OAuth apps › Expiring access tokens）：

- 访问令牌 8 小时过期（`expires_in` 固定为 28800），刷新令牌 6 个月不用即过期（`refresh_token_expires_in` 固定为 15897600）；时长不能自定义。
- 用刷新令牌（`POST https://github.com/login/oauth/access_token`，`grant_type=refresh_token`）换回一对新令牌，旧的两个随即失效；新刷新令牌的有效期重新计算。所以只要 6 个月内用过一次就一直保持登录，不需要每 8 小时刷新。
- 设备码流程得到的令牌刷新时不需要 client secret。
- 打开或关闭这个设置只影响之后发出的令牌，已有的令牌保持原样；要换成另一种需要重新登录。

工作台的做法（`modules/github/github.credential.ts`、`github.service.ts`）：

- 凭据（访问令牌、刷新令牌与两者的过期时间）以 JSON 加密存放在 `secrets.json` 的 `github.token` 项；该项是纯字符串时按不过期的访问令牌读取。
- 取令牌时（读取账号、推送、克隆、建仓库、列仓库），访问令牌过期前 5 分钟内或已过期就先换新并保存；同一时间只换一次，刷新令牌换过即作废，并发去换会互相顶掉。
- 读取账号返回 401（令牌在 GitHub 上被提前撤销）且有刷新令牌时，换一次再试。
- 刷新令牌被拒或已过期时删除凭据，设置页提示登录已过期；连不上 GitHub 时只标记无法连接，不删除。
- 应用没有开启令牌过期时（响应里没有 `refresh_token`），令牌不过期，不做刷新。
