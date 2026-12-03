import type { RouteRecordRaw } from 'vue-router'
import { TOOL_ROUTES } from '../../../../shared/tool-routes'
import EditorWindowView from './views/EditorWindowView.vue'

export const studioEditorRoutes: RouteRecordRaw[] = [
  {
    path: TOOL_ROUTES.editor,
    name: 'studioEditor',
    component: EditorWindowView,
    meta: { bare: true, titleKey: 'studioEditor.title' }
  }
]
