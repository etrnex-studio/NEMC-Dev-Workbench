/** 外部能力的端口接口，实现由调用方注入，便于用临时目录或内存数据测试。 */

export interface DirEntry {
  readonly name: string
  readonly kind: 'file' | 'dir'
}

/** 只读文件访问；路径为本机绝对路径。 */
export interface FileSystemPort {
  /** 读取 UTF-8 文本；不存在、不是文件或超过大小上限时返回 null。 */
  readText(path: string): Promise<string | null>
  /** 列出直接子项，不含符号链接；不是目录时返回 null。 */
  list(dir: string): Promise<DirEntry[] | null>
  exists(path: string): Promise<boolean>
}
