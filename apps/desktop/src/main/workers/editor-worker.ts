/** 离线 JSON UI 引擎子进程入口：运行在 Electron UtilityProcess 中，常驻只读基座缓存。 */
import { createJsonUiEngineHost, type RenderSceneOptions } from '@etrnex-studio/jsonui-engine'

type WorkerRequest =
  | { readonly id: number; readonly kind: 'render'; readonly options: RenderSceneOptions }
  | { readonly id: number; readonly kind: 'invalidate'; readonly packRoot?: string }

const host = createJsonUiEngineHost()
const parentPort = process.parentPort

if (parentPort) {
  parentPort.on('message', (event) => {
    const req = event.data as WorkerRequest
    try {
      if (req.kind === 'invalidate') {
        host.invalidatePack(req.packRoot)
        parentPort.postMessage({ id: req.id, ok: true, result: null })
        return
      }
      const result = host.renderScene(req.options)
      parentPort.postMessage({ id: req.id, ok: true, result })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      parentPort.postMessage({ id: req.id, ok: false, error: message })
    }
  })
}
