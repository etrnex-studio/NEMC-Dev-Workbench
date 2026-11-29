import { defineRoute, type AnyRoute } from '../../../ipc/router'
import type { TestingCtx } from '../testing.ctx'
import { callMcdkTool, captureScreenshot } from './inspect.mcdk'
import { openCapture, openPerfWindow, perfDataset, perfResults, tracyLive } from './inspect.perf'
import {
  debugConfigSchema,
  executeSchema,
  jobSchema,
  jsonUiNodeSchema,
  jsonUiScreenSchema,
  mcdkCallSchema,
  openSourceSchema,
  perfStartSchema,
  screenshotSchema,
  sourceSchema
} from './inspect.schema'
import {
  executeCode,
  jsonUiChildren,
  jsonUiNode,
  jsonUiRoots,
  jsonUiScreens,
  perfDoctor,
  perfStart,
  perfStatus,
  perfStop
} from './inspect.service'
import { openSource } from './inspect.source'
import { writeDebugConfig } from './inspect.vscode'

function debugRoutes(ctx: TestingCtx): AnyRoute[] {
  return [
    defineRoute({
      channel: 'logs:execute',
      schema: executeSchema,
      handle: (i) => executeCode(ctx, i)
    }),
    defineRoute({
      channel: 'logs:mcdk-call',
      schema: mcdkCallSchema,
      handle: (i) => callMcdkTool(ctx, i)
    }),
    defineRoute({
      channel: 'logs:screenshot',
      schema: screenshotSchema,
      handle: (i) => captureScreenshot(ctx, i)
    }),
    defineRoute({
      channel: 'logs:open-source',
      schema: openSourceSchema,
      handle: (i) => openSource(ctx, i)
    }),
    defineRoute({
      channel: 'logs:jsonui-screens',
      schema: sourceSchema,
      handle: (i) => jsonUiScreens(ctx, i.sourceId)
    }),
    defineRoute({
      channel: 'logs:jsonui-roots',
      schema: jsonUiScreenSchema,
      handle: (i) => jsonUiRoots(ctx, i)
    }),
    defineRoute({
      channel: 'logs:jsonui-children',
      schema: jsonUiNodeSchema,
      handle: (i) => jsonUiChildren(ctx, i)
    }),
    defineRoute({
      channel: 'logs:jsonui-node',
      schema: jsonUiNodeSchema,
      handle: (i) => jsonUiNode(ctx, i)
    }),
    defineRoute({
      channel: 'testing:debug-config',
      schema: debugConfigSchema,
      handle: (i) => writeDebugConfig(ctx, i.projectId)
    })
  ]
}

function perfRoutes(ctx: TestingCtx): AnyRoute[] {
  return [
    defineRoute({
      channel: 'perf:doctor',
      schema: sourceSchema,
      handle: (i) => perfDoctor(ctx, i.sourceId)
    }),
    defineRoute({
      channel: 'perf:start',
      schema: perfStartSchema,
      handle: (i) => perfStart(ctx, i)
    }),
    defineRoute({ channel: 'perf:status', schema: jobSchema, handle: (i) => perfStatus(ctx, i) }),
    defineRoute({ channel: 'perf:stop', schema: jobSchema, handle: (i) => perfStop(ctx, i) }),
    defineRoute({
      channel: 'perf:results',
      schema: sourceSchema,
      handle: (i) => perfResults(ctx, i.sourceId)
    }),
    defineRoute({ channel: 'perf:dataset', schema: jobSchema, handle: (i) => perfDataset(ctx, i) }),
    defineRoute({
      channel: 'perf:open-tracy',
      schema: jobSchema,
      handle: (i) => openCapture(ctx, i)
    }),
    defineRoute({
      channel: 'perf:tracy-live',
      schema: sourceSchema,
      handle: (i) => tracyLive(ctx, i.sourceId)
    }),
    defineRoute({
      channel: 'perf:open-window',
      schema: sourceSchema,
      handle: async (i) => openPerfWindow(ctx, i.sourceId)
    })
  ]
}

export const inspectRoutes = (ctx: TestingCtx): AnyRoute[] => [
  ...debugRoutes(ctx),
  ...perfRoutes(ctx)
]
