import type { RouteRecordRaw } from 'vue-router'
import { TOOL_ROUTES } from '../../../../shared/tool-routes'

export const studioEditorRoutes: RouteRecordRaw[] = [
  {
    path: TOOL_ROUTES.editor,
    name: 'studioEditor',
    component: () => import('./views/EditorWindowView.vue'),
    meta: { bare: true, titleKey: 'studioEditor.title' }
  }
]
