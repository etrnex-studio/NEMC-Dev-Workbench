/** 公开请求的会话：不带 Cookie 的内存分区（官网文档、发布页与下载、平台 CDN 图片），与开发者平台的会话隔离。 */
import { session, type Session } from 'electron'

const PUBLIC_PARTITION = 'nw-public'

export const publicSession = (): Session =>
  session.fromPartition(PUBLIC_PARTITION, { cache: false })
