# 参与开发

## 准备

1. 按 [开发环境搭建](docs/dev/setup.md) 准备 Node 26、pnpm 12 与 Git，执行 `pnpm install`。
2. 阅读 [工程规范](docs/conventions/engineering.md) 和 [平台交互安全规则](docs/conventions/platform-safety.md)；改界面前读 [组件规范](docs/ui/design-system.md)。

## 流程

1. 从 `main` 拉出分支，按 [Git 流程](docs/conventions/git-workflow.md) 命名分支、书写提交。
2. 开发时用 `pnpm dev`。不需要真实账号：登录页的“使用演示数据体验”进入演示账号，请求由内置的演示平台应答，不访问网络。
3. 修复缺陷时先补一个能复现问题的测试；新增的 service、mapper、transport 要有单测。
4. 提交前运行 `pnpm check`，它包含 lint、注释与禁用词体检、格式、类型、端点代码生成与覆盖、依赖边界、未使用代码和单元测试，各步骤见 [工程规范 §13](docs/conventions/engineering.md#13-提交前检查)。改动涉及构建配置或分发依赖时，再运行 `pnpm build`（同时检查第三方许可白名单）。
5. 发起 PR 并填写模板；涉及界面的改动附截图。CI 在 Windows 上运行 `pnpm check` 与 `pnpm build`。

## Issue 与标签

- 新建 Issue 时选择模板：问题反馈、功能请求、机审结果对照（模拟审查与平台机审不一致）、文档与文案。安全问题按模板入口私下报告，不公开提交。
- 标签定义在 `.github/labels.json`，改动合入 `main` 后由 Labels 工作流同步到仓库；手动运行时可以选择删除表外的标签。
- 标签分四组：
  - **类型**：问题、功能、机审对照、文档；由模板自动加上。
  - **状态**：一个 Issue 同时只有一个状态标签。
    - 进行中：待确认 →（需要更多信息）→ 计划更新（已接受，时间未定）→ 排期中（已排入近期版本）→ 开发中 → 待发布 → 已发布。
    - 关闭时的原因：不予采纳、重复、无法复现。
  - **优先级**：高、中、低。
  - **范围**：按功能区划分，例如项目、开发测试、模拟审查、平台。

## 测试与平台账号

- 测试与 CI 不访问真实的开发者平台。启动应用做自动化测试或截图时，使用临时的数据目录（`--user-data-dir`），做法见 [工程规范 §11](docs/conventions/engineering.md#11-测试)。
- 用自己的真实账号验证时，界面上确认的写操作会真实发给平台，后果由操作者自行承担。
- 不要把 Cookie、令牌、签名、真实账号或组件 ID 写进代码、日志、测试夹具、文档或 PR。

## 文档

- 行为、目录或接口认知有变化时，在同一个 PR 中更新 `docs/`，把正文改成当前事实，写法见 [文档规范](docs/conventions/documentation.md)。
- 重要的技术选择以 ADR 记录在 [docs/project/decisions/](docs/project/decisions/README.md)。
- `docs/internal/` 是维护者本机的内部文档，不入库；对外文档不依赖它。

## 许可

本项目以 [MIT](LICENSE) 许可发布，提交的贡献按同一许可授权。
