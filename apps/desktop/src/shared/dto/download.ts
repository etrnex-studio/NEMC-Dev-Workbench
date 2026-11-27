/** 下载进度：开发套件的下载等长时间下载通过事件推送。 */
export interface DownloadProgress {
  readonly received: number
  /** 总字节数；未知时为 0。 */
  readonly total: number
}
