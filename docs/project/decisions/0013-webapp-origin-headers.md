# ADR-0013 文件服务带网页端来源头

- 状态：已接受
- 日期：2026-11-24
- 决策者：项目所有者

## 背景

真实账号下的图片上传全部失败。日志显示文件服务（`fp.ps.netease.com`）对上传返回 `HTTP 200`、`text/html`，不是网页端拿到的 JSON（项目所有者在本机运行时记录，等级 A）。上传地址、表单字段（`fpfile`、`Authorization`）与令牌参数都与网页镜像一致（B），Electron 会话发送 multipart 正常（本地服务器验证）。剩下的差异是请求来源：网页端从 `https://mcdev.webapp.163.com` 页面发出请求，带 `Origin` 与 `Referer`；工作台从主进程发出，没有这两个头（这也是旧项目审计列出的写链路疑点之一）。

曾考虑接入的外部公告源（`g79.preview-notice.nie.netease.com`）无论带不带来源头都返回 `403`（A），项目所有者确认现网网页端已没有“平台公告”入口，只有活动海报与新闻资讯，判定为弃用接口，工作台不接入。

[平台安全规则 §4](../../conventions/platform-safety.md#4-不做的事) 原本规定“不伪装成其他客户端”。

## 决策

1. 只对 `WEBAPP_ORIGIN_URLS`（文件服务 `fp`/`pfp.ps.netease.com`）补上网页端的 `Origin: https://mcdev.webapp.163.com` 与 `Referer: https://mcdev.webapp.163.com/`。业务 API 不加。
2. 在会话层用 `webRequest.onBeforeSendHeaders` 补头：Chromium 不允许在请求参数里直接设置 `Referer`，在参数里设置 `Origin` 又会让请求进入跨域检查。
3. 上传失败时，日志记录出错的阶段、HTTP 状态、内容类型与 HTML 页面标题（不含正文与凭据），以便判断原因。

## 后果

- 平台安全规则 §4 增加这一例外。
- 上传是否因此恢复以真实账号的上传结果为准；仍失败时，日志中的阶段、HTTP 状态与页面标题用于定位原因。
