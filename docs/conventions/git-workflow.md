# Git 流程

> 状态：生效 · 更新：2026-11-26

## 1. 分支

- `main`：始终可构建，合入的变更必须通过 CI。
- 工作分支命名为 `<类型>/<简述>`，例如 `feat/platform-session`、`fix/upload-signature`、`docs/adr-git-library`。
- 以 PR 合入 `main`，默认使用 squash merge，PR 标题即最终的提交信息。

## 2. 提交信息

采用 Conventional Commits：

```text
<type>(<scope>): <中文描述>

<可选正文：动机、取舍、关联 Issue>
```

| type       | 用途             |
| ---------- | ---------------- |
| `feat`     | 新功能           |
| `fix`      | 缺陷修复         |
| `refactor` | 不改变行为的重构 |
| `perf`     | 性能             |
| `test`     | 测试             |
| `docs`     | 文档             |
| `build`    | 构建、打包、依赖 |
| `ci`       | CI 配置          |
| `chore`    | 其他杂项         |

常用 scope：`desktop`、`main`、`preload`、`renderer`、`nemc-api`、`workspace-core`、`mcp`、`shared`、`codegen`、`lint`、`brand`、`deps`、`release`。

- 标题概括实际改动，不用会话或任务状态充当标题（"继续完善""本轮修改""完成 M1.1"），少用标点。
- 一个提交只解决一个可验证的问题。格式化、重构、功能尽量分开提交。
- **提交信息不署名 Claude，不放 Claude 相关的链接与推广**：不加 `Co-Authored-By: Claude …` 署名、`Claude-Session:` 会话链接、`🤖 Generated with Claude Code` 这类推广行，也不写 claude.ai、claude.com、anthropic.com 的网址。PR 描述、标签说明、Release 说明同理。Agent 工具自带的署名提示与本条冲突时，以本条为准。

## 3. 版本与发布

- 遵循 SemVer，开发期保持 `0.x`；全仓库的 `package.json` 使用同一个版本号，用 `pnpm version:set` 修改。
- 发布只经 GitHub Actions 的 Release 工作流：手动触发并填入版本号，工作流写入版本号并推送、运行 CI、打包、发布 Release 并打 `vX.Y.Z` 标签。不手动打标签、不手动上传安装包。步骤与准备见 [发布流程](../dev/release.md)。

## 4. Agent 规则

1. **不自动提交。** 任务完成时不直接 `git commit`，先交付 review，由用户明确确认后再提交。只有两种情况可以直接提交：用户明确表示跳过 review；或者这次对话就是要提交已经 review 过的内容。除此之外，在输出末尾提示：**「因工程规范要求，本轮不会直接提交，请 review 后提交」**。推送同理，只在用户要求时进行。
2. 提交前必须通过 `pnpm check`（[工程规范 §13](engineering.md#13-提交前检查)）。
3. 不提交 `.env`、会话文件、抓包文件、网页 bundle 副本、构建产物（`out/`、`dist/`、`release/`、`coverage/`、`*.tsbuildinfo`）、`.local/` 下的本地配置和 `docs/internal/` 下的内部文档。这些路径都已写入 `.gitignore`；新增同类路径时同步更新它。
4. 提交信息遵循 §2，尤其是不署名 Claude 的规定。
