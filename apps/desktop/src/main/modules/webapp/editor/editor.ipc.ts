import { z } from 'zod'
import { defineRoute, type AnyRoute } from '../../../ipc/router'
import { approve } from '../webapp.approve'
import type { WebappContext } from '../webapp.context'
import { preflightSaveItem, saveItem } from './editor.save'
import {
  applyReviewSchema,
  fileDataSchema,
  fileSchema,
  guideSaveSchema,
  guideSchema,
  imageSchema,
  itemSchema,
  keywordSchema,
  projectPackageSchema,
  saveSchema,
  videoDataSchema
} from './editor.schema'
import { guideView, itemView, loadContext, saveGuide } from './editor.service'
import type { EditorUploads } from './editor.uploads'

function readRoutes(ctx: WebappContext, uploads: EditorUploads): AnyRoute[] {
  return [
    defineRoute({
      channel: 'editor:context',
      schema: z.null(),
      handle: () => loadContext(ctx.gate)
    }),
    defineRoute({
      channel: 'editor:item',
      schema: itemSchema,
      handle: ({ id }) => ctx.gate.read((client) => itemView(client, id))
    }),
    defineRoute({
      channel: 'editor:preflight-save',
      schema: saveSchema,
      handle: async (request) => {
        const lookup = await uploads.current()
        return ctx.gate.read((client) => preflightSaveItem(client, lookup, request))
      }
    }),
    defineRoute({
      channel: 'editor:search-prerequisites',
      schema: keywordSchema,
      handle: ({ keyword }) => ctx.gate.read((client) => client.editor.searchPrerequisites(keyword))
    }),
    defineRoute({
      channel: 'editor:search-collections',
      schema: keywordSchema,
      handle: ({ keyword }) => ctx.gate.read((client) => client.editor.searchCollections(keyword))
    })
  ]
}

function uploadRoutes(uploads: EditorUploads): AnyRoute[] {
  return [
    defineRoute({
      channel: 'editor:upload-image',
      schema: imageSchema,
      handle: (image) => uploads.image(image)
    }),
    defineRoute({
      channel: 'editor:upload-file',
      schema: fileSchema,
      handle: ({ kind, ...category }) => uploads.file(kind, category)
    }),
    defineRoute({
      channel: 'editor:upload-file-data',
      schema: fileDataSchema,
      handle: (file) => uploads.fileData(file)
    }),
    defineRoute({
      channel: 'editor:upload-project-package',
      schema: projectPackageSchema,
      handle: (input) => uploads.projectPackage(input)
    }),
    defineRoute({
      channel: 'editor:upload-video',
      schema: z.null(),
      handle: () => uploads.video()
    }),
    defineRoute({
      channel: 'editor:upload-video-data',
      schema: videoDataSchema,
      handle: (video) => uploads.videoData(video)
    })
  ]
}

/** 攻略：已有组件的增删改立即生效（不随保存提交）。 */
function guideRoutes(ctx: WebappContext, uploads: EditorUploads): AnyRoute[] {
  return [
    defineRoute({
      channel: 'editor:guide',
      schema: guideSchema,
      handle: (target) => ctx.gate.read((client) => guideView(client, target))
    }),
    defineRoute({
      channel: 'editor:guide-save',
      schema: guideSaveSchema,
      handle: async (input) => {
        const lookup = await uploads.current()
        return ctx.gate.write('postItemGuide', (client) => saveGuide(client, lookup, input))
      }
    }),
    defineRoute({
      channel: 'editor:guide-remove',
      schema: guideSchema,
      handle: ({ itemId, guideId }) =>
        ctx.gate.write('postItemGuide', (client) => client.editor.removeGuide(itemId, guideId))
    })
  ]
}

function writeRoutes(ctx: WebappContext, uploads: EditorUploads): AnyRoute[] {
  return [
    defineRoute({
      channel: 'editor:save',
      schema: saveSchema,
      handle: async (request) => {
        const lookup = await uploads.current()
        return ctx.gate.write('postCategory', (client) => saveItem(client, lookup, request))
      }
    }),
    defineRoute({
      channel: 'editor:apply-review',
      schema: applyReviewSchema,
      handle: ({ itemId, ...input }) =>
        ctx.gate.write('changeItemStatus', (client) =>
          client.editor.applyReview(itemId, input, approve(ctx, itemId, 'apply_review'))
        )
    })
  ]
}

/** 手机版组件的新建与编辑的 IPC 路由；上传凭证缓存与其他资源共用，随应用退出清空。 */
export function editorRoutes(ctx: WebappContext, uploads: EditorUploads): AnyRoute[] {
  return [
    ...readRoutes(ctx, uploads),
    ...uploadRoutes(uploads),
    ...guideRoutes(ctx, uploads),
    ...writeRoutes(ctx, uploads)
  ]
}
