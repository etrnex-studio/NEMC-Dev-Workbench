# ADR-0016 GitHub 授权采用 OAuth App 的设备码流程

- 状态：已接受
- 日期：2026-11-24
- 决策者：项目所有者（要求支持 GitHub OAuth 登录，后续功能可能需要较大权限；OAuth 应用由项目所有者配置）

## 背景

1. 第二阶段要把项目推送到 GitHub、创建远程仓库，以后还可能用到 Actions 与 Release，需要用户授权的 GitHub 访问令牌。
2. 桌面应用不能安全地保存 OAuth 的 client secret；在本机起回调服务器也会引入端口与防火墙问题。
3. 工作台目前的机密（平台会话）都只在主进程，渲染进程拿不到；新的令牌必须遵守同样的约束（[平台安全规则 §3](../../conventions/platform-safety.md#3-敏感数据)）。

## 决策

1. **使用 OAuth App + 设备码流程**（Device Flow）：主进程向 `https://github.com/login/device/code` 申请用户码，界面显示用户码并在浏览器打开验证页，主进程按返回的间隔轮询 `https://github.com/login/oauth/access_token`。设备码流程不需要 client secret，也不需要回调地址。
2. **client ID 在构建时注入**：写在随仓库提交的 `apps/desktop/app.config.json`，同名环境变量 `MAIN_VITE_GITHUB_CLIENT_ID` 可以覆盖；`electron.vite.config.ts` 把它定义为常量交给主进程。都为空时设置页显示“未配置 GitHub 应用”，不发出任何请求。client ID 不是机密，可以出现在仓库与发行包里。
3. **权限范围**：`repo`、`workflow`、`read:org`、`read:user`、`user:email`。范围写在 `main/modules/github` 的常量中；以后不需要的范围再收窄。
4. **令牌保存**：经 Electron `safeStorage` 加密后存入用户数据目录的 `secrets.json`（`main/infra/secret-store.ts`）。令牌不进入渲染进程、日志与设置文件。系统没有可用的加密服务时（例如 Linux 没有密钥环），令牌只保存在内存中，本次运行有效，并在界面上说明。
5. **退出登录**：删除本地令牌。吊销授权需要 client secret，工作台不做，界面提供 GitHub 的“已授权应用”页面链接，由用户自行吊销。
6. **网络范围**：只放行 `https://github.com/login/` 与 `https://api.github.com/` 两个前缀（`main/infra/web-api.ts`），不带 Cookie，不跟随重定向。

## 备选

- **GitHub App 的用户令牌**：权限可以更细，但令牌 8 小时过期，刷新需要 client secret，桌面端做不到。
- **手动填写个人访问令牌**：可以作为以后的备用入口，但不如设备码流程方便，也容易让用户给出过大的权限。

## 后果

- 项目所有者需要在 GitHub 创建 OAuth App 并勾选 “Enable Device Flow”，步骤见 [GitHub 授权配置](../../dev/github-oauth.md)。
- 项目的 OAuth App 已创建，client ID 写在 `apps/desktop/app.config.json`，贡献者无需额外配置即可测试登录。
- 新增对 GitHub 的网络访问，在关于页与隐私说明中列出。
