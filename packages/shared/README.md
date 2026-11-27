# @workbench/shared

跨包共享的结果模型、脱敏工具、Cookie 文本解析与版本比较。零运行时依赖，主进程、preload、渲染进程与所有工作区包都可以引用。

## 公开出口

| 名称                                                                     | 说明                                                                                                                      |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `Result<T>` / `Ok<T>` / `Failure` / `FailureKind` / `FailureParams`      | 统一结果模型；失败分为 `rejected`、`unauthenticated`、`unknown`、`invalid`、`internal`，可带失败码 `code` 与参数 `params` |
| `ok(value)` / `fail(kind, message, extra?)` / `isOk(result)` / `mapOk`   | 构造、判断与转换                                                                                                          |
| `redactText` / `redactHeaders` / `redactUrl` / `REDACTED`                | 日志与诊断输出前的脱敏                                                                                                    |
| `parseCookieHeader(text)` / `CookiePair` / `ParsedCookieHeader`          | 解析粘贴的 Cookie 请求头：兼容前缀与换行，跳过 Set-Cookie 属性并读出有效期                                                |
| `SESSION_COOKIES` / `REQUIRED_SESSION_COOKIES` / `missingSessionCookies` | 平台会话 Cookie 的名称；脱敏与登录校验共用                                                                                |
| `compareVersions(a, b)`                                                  | 点分数字版本的比较（`1.6.5`、`3.10.0.467018`），缺少或不是数字的段按 0 计                                                 |

失败分类的处理约定见 [工程规范 §8](../../docs/conventions/engineering.md#8-错误与结果)。

## 测试

`pnpm --filter @workbench/shared test`。
