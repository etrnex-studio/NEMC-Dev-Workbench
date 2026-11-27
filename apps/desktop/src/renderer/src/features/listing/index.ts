import { editorRoutes } from './editor'
import { resourcesRoutes } from './resources'
import { listingPageRoutes } from './routes'

/** 上架与资源管理：组件列表与详情、新建与编辑、其他资源各自维护路由，在这里合并。 */
export const listingRoutes = [...listingPageRoutes, ...editorRoutes, ...resourcesRoutes]
