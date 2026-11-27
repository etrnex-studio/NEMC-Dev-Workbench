/** 按上限读取响应正文，避免异常的响应占满内存。 */

/** 读出响应正文；超过 maxBytes 时停止读取并取消连接，返回 null。 */
export async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array | null> {
  const total = Number(res.headers.get('content-length')) || 0
  if (total > maxBytes) {
    await res.body?.cancel()
    return null
  }
  const reader = res.body?.getReader()
  const chunks: Uint8Array[] = []
  let received = 0
  for (let chunk = await reader?.read(); chunk && !chunk.done; chunk = await reader?.read()) {
    received += chunk.value.byteLength
    if (received > maxBytes) {
      await reader?.cancel()
      return null
    }
    chunks.push(chunk.value)
  }
  const out = new Uint8Array(received)
  let at = 0
  for (const chunk of chunks) {
    out.set(chunk, at)
    at += chunk.byteLength
  }
  return out
}
