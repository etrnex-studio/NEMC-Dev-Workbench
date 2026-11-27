import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import type { EditorUploads } from '../editor/editor.uploads'
import type { WebappContext } from '../webapp.context'
import { comboRoutes } from './combo/combo.ipc'
import { createComboPageService } from './combo/combo.service'
import { lobbyRoutes } from './lobby/lobby.ipc'
import { createLobbyPageService } from './lobby/lobby.service'
import { personaRoutes } from './persona/persona.ipc'
import { createPersonaPageService } from './persona/persona.service'
import { imageUploadSchema, videoDataSchema } from './resources.schema'
import { loadContext } from './resources.service'
import { createResourcesUploadService } from './resources.upload'

/** 手机版其他资源：整合包、联机大厅商品、个性化皮肤的 IPC 路由。 */
export function resourcesRoutes(ctx: WebappContext, uploads: EditorUploads): AnyRoute[] {
  const upload = createResourcesUploadService(ctx, uploads)
  return [
    defineRoute({
      channel: 'resources:context',
      schema: z.null(),
      handle: () => ctx.gate.read(loadContext)
    }),
    defineRoute({
      channel: 'resources:upload-image',
      schema: imageUploadSchema,
      handle: (image) => upload.image(image)
    }),
    defineRoute({
      channel: 'resources:upload-video',
      schema: z.null(),
      handle: () => upload.video()
    }),
    defineRoute({
      channel: 'resources:upload-video-data',
      schema: videoDataSchema,
      handle: ({ bytes, fileName }) => upload.videoData({ bytes, name: fileName })
    }),
    ...comboRoutes(ctx, createComboPageService(ctx, uploads)),
    ...lobbyRoutes(ctx, createLobbyPageService(ctx, uploads)),
    ...personaRoutes(ctx, createPersonaPageService(ctx))
  ]
}
