# ADR-0015 使用系统已安装的 Git

- 状态：已接受（第 5 条凭据的传递方式被 [ADR-0023](0023-git-credentials-header.md) 取代）
- 日期：2026-11-24
- 决策者：项目所有者（要求“自动检测 Git，没有时引导到官网安装，工作台不负责安装”）

## 背景

1. 第二阶段的项目默认是 Git 仓库（[项目模型](../../architecture/project-model.md)、[项目管理设计](../../architecture/project-management.md)）。Git 库的选型（dugite / simple-git / isomorphic-git）尚未确定。
2. 项目所有者要求：设置页自动检测 Git；没有安装时只给出官网链接，工作台不下载、不安装 Git。
3. 用户往往同时使用命令行、IDE 与 GitHub Desktop，工作台的仓库操作应当与这些工具看到的完全一致。

## 决策

1. **调用用户已安装的 `git` 可执行文件**，不内置 Git（排除 dugite），不使用纯 JS 实现（排除 isomorphic-git：子模块、钩子、大仓库与凭据行为都与命令行不一致）。
2. **自己写一层薄封装**，不引入 simple-git：子进程统一经 `main/infra/process-runner.ts`，不经 shell、参数以数组传递、有超时与输出上限；Git 相关的参数拼装与输出解析放在 `main/modules/git`。
3. **查找顺序**：设置中手动指定的路径 → `PATH` → 常见安装位置（Windows：`%ProgramFiles%\Git\cmd`、`%LOCALAPPDATA%\Programs\Git\cmd`；macOS：`/opt/homebrew/bin`、`/usr/local/bin`；Linux：`/usr/bin`、`/usr/local/bin`）。找到后运行 `git --version` 校验，低于 2.31 时提示升级（`git init -b` 需要 2.28；推送时经 `GIT_CONFIG_*` 环境变量传入请求头需要 2.31）。
4. **不修改用户的全局 Git 配置**。全局身份（`user.name`、`user.email`）只读显示；以后需要时在仓库内配置或按命令传参。
5. 远程操作的凭据（例如 GitHub 令牌）只在单次命令中经环境变量与 askpass 提供，不写入凭据管理器、不写入仓库配置；具体做法随远程功能另行记录。

## 后果

- 用户需要自行安装 Git。没有 Git 时，设置页显示官网链接 <https://git-scm.com/downloads>；项目仍可创建为普通目录，之后再初始化仓库。
- macOS 上 `/usr/bin/git` 可能只是命令行工具的占位程序，首次运行会弹出系统安装提示，因此不把它放进自动查找的位置；用户可以手动指定。
- 不同 Git 版本的输出格式差异由解析代码处理，解析一律使用 `--porcelain` 等稳定格式。
