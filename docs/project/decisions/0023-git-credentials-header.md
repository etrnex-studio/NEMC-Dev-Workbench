# ADR-0023 Git 远程凭据经单次命令的请求头传入

- 状态：已接受
- 日期：2026-11-26
- 决策者：项目所有者（凭据不落盘、不弹出额外的登录窗口）；方案由 Agent 实现 GitHub 克隆时确定

## 背景

1. [ADR-0015](0015-system-git.md) 第 5 条：远程操作的凭据只在单次命令中经环境变量与 askpass 提供，不写入凭据管理器、不写入仓库配置，具体做法随远程功能另行记录。它的背景中写的“Git 库选型尚未确定”是当时的状态，已由该 ADR 的决策 1、2 确定为调用系统 `git` 并自写一层薄封装。
2. 克隆 GitHub 仓库时要带上用户授权的令牌（[ADR-0016](0016-github-device-flow.md)）。
3. askpass 需要一个可执行的辅助程序：打包后的应用关闭了以 Node 方式运行的 fuse，只能另外分发一个脚本或程序，又多一处要维护和签名的文件。
4. Git for Windows 自带 Git Credential Manager，凭据缺失或失效时会弹出它自己的登录窗口，用户会误以为是工作台在索要密码。

## 备选

1. askpass 辅助程序：见背景第 3 条。
2. 把令牌写进远程地址（`https://<令牌>@github.com/...`）：令牌会进入 `.git/config` 与进程列表。
3. 经 `GIT_CONFIG_*` 环境变量给这一条命令加请求头。

## 决策

1. 取代 ADR-0015 第 5 条中“经环境变量与 askpass 提供”的做法：GitHub 令牌经 `GIT_CONFIG_COUNT`、`GIT_CONFIG_KEY_0`、`GIT_CONFIG_VALUE_0` 设置 `http.https://github.com/.extraheader`，值为 `AUTHORIZATION: basic <base64(x-access-token:令牌)>`，只作用于这一条命令与 `https://github.com/` 下的地址。
2. 每条 Git 命令都设 `GIT_TERMINAL_PROMPT=0` 与 `GCM_INTERACTIVE=never`，不弹出终端提示或凭据管理器的登录窗口；认证失败时给出说明。
3. 令牌不出现在命令行参数、远程地址、仓库配置与凭据管理器中。ADR-0015 第 5 条的这一原则不变。
4. `GIT_CONFIG_*` 环境变量需要 Git 2.31 及以上，与 ADR-0015 第 3 条的最低版本一致。

## 后果

- 不需要随应用分发额外的辅助程序。
- 只有 `github.com` 的 HTTPS 地址会带上工作台的令牌。其他远程（自建服务、SSH）使用用户自己的 Git 凭据配置；凭据缺失时命令直接失败，不弹窗。
