/** 推送 UUID 设置的重置与快照（规则见 docs/architecture/project-management.md §14）。 */
import { sameUuids, type WorkbenchBinding, type WorkbenchFile } from '@workbench/workspace-core'

/** 已经确定了推送的 UUID 方式（沿用源码或已有改写表）的绑定。 */
export const hasPushSetting = (b: WorkbenchBinding): boolean =>
  b.keepUuids || Object.keys(b.uuids).length > 0

/**
 * 源码 UUID 变了之后（重新生成、增删包、在工作台外修改）：各绑定回到第一次推送前的状态，快照作废，
 * 平台页提示重新选择。没有绑定确定过方式时原样返回。
 */
export function resetPushUuids(file: WorkbenchFile): WorkbenchFile {
  if (!file.bindings.some(hasPushSetting)) return file
  return {
    ...file,
    bindings: file.bindings.map((b) => ({ ...b, keepUuids: false, uuids: {} })),
    publish: { uuidPerComponent: file.publish.uuidPerComponent, uuidsReset: true }
  }
}

/** 确定推送的 UUID 方式时记下源码 UUID 的快照并清除重置提示；没有变化时原样返回。 */
export function recordSourceUuids(file: WorkbenchFile, uuids: readonly string[]): WorkbenchFile {
  const { publish } = file
  if (!publish.uuidsReset && publish.sourceUuids && sameUuids(publish.sourceUuids, uuids))
    return file
  return {
    ...file,
    publish: { uuidPerComponent: publish.uuidPerComponent, sourceUuids: [...uuids] }
  }
}
