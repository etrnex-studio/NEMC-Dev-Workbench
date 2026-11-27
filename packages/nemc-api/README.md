# @workbench/nemc-api

网易我的世界开发者平台网页接口的 TypeScript 客户端（非官方）。不依赖 Electron、Node 文件系统与界面库；会话与 Cookie 由注入的 `fetch` 所在的环境负责，本包不保存任何凭据。

目录与边界见[目录与边界 §4.2](../../docs/architecture/source-layout.md#42-packagesnemc-api)，审核门禁见[架构总览 §7](../../docs/architecture/overview.md#7-审核门禁)。

## 公开出口

| 名称                        | 说明                                                                                                                                         |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `createNemcClient(options)` | 组合传输层、审批登记处与各领域服务（账号、上架与编辑、资源、数据分析、收益、社区、开发者、激励、推广券、营销活动等）                         |
| `createTransport(options)`  | 传输层：注入 `fetch`；带超时；按 HTTP 状态与 `{status,msg,data}` 包络返回 `Result`；相对基址解析，拒绝换协议、换域名与越出基址的地址         |
| `createApprovalRegistry()`  | 一次性审批凭证：绑定（渠道, 组件, 动作），用一次即作废；审核类请求没有有效凭证时不会发出                                                     |
| `endpoints`                 | 由 `tools/codegen` 从 `src/endpoints/catalog.json` 生成的端点表，附带方法与证据标记；领域服务的覆盖情况见 `endpoint-coverage.md`（生成文件） |
| `uploadVoucher`             | filepicker 上传结果转成提交用的凭证（body + 签名）                                                                                           |
| 平台常量                    | `PLATFORM_API_BASE`、`WEBAPP_ORIGIN`、会话 Cookie 的域与续期时长、登录窗口的导航白名单等                                                     |
| 规则                        | 周末秒杀的报名规则（`FLASH_SALE_RULES`、`candidateDates` 等纯函数）、推广位表 `PROMOTION_SLOTS`                                              |
| 类型                        | `Transport`、`FetchLike`、`ReviewApproval`、`Endpoint` 与各领域服务的类型与视图模型                                                          |

子路径：

- `@workbench/nemc-api/demo`：`createDemoPlatform()`，按端点路径在内存中应答的演示平台，不访问网络；每个实例一份独立状态，写操作只改变这份状态。桌面端的演示账号使用它。
- `@workbench/nemc-api/testing`：`createMockFetch`、`jsonResponse`，只能在 `*.test.ts` 中使用（依赖规则检查）。

## 约定

- 平台原始字段只出现在 `*.mapper.ts`、`endpoints/` 与演示数据 `*.demo.ts`；对外只给出领域视图模型。
- 审核类请求（所有 `DELETE`，以及提审、撤销、自测、加急、免审、上架、催审等动作）在传输层按最终地址的路径段识别，没有匹配的审批凭证时不发出。
- 端点目录中的路径来自网页前端的静态审计，平台事实按证据等级标注（[文档规范 §4](../../docs/conventions/documentation.md)）。网页端不调用、单独定义的端点放在 `src/endpoints/studio.ts`。

## 命令

```bash
pnpm --filter @workbench/nemc-api test   # 单元测试（mock 传输与演示平台，不访问网络）
pnpm codegen                             # catalog.json → endpoints.gen.ts
pnpm codegen:check                       # 只比对（pnpm check 使用）
pnpm coverage:endpoints                  # 重新生成 endpoint-coverage.md
```
