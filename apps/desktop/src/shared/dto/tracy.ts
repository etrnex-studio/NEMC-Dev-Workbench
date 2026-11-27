/** Tracy Profiler：查看 Native 性能分析的完整时间线；版本锁定为与 MCDK 采集协议一致的 0.11.1。 */

/** found 可用；missing 没有；invalid 手动指定的路径不可用。 */
type TracyState = 'found' | 'missing' | 'invalid'

export interface TracyStatus {
  readonly state: TracyState
  readonly path: string | null
  /** custom 设置中指定；downloaded 工作台下载。 */
  readonly source: 'custom' | 'downloaded' | null
  readonly version: string
  readonly customPath: string | null
}
