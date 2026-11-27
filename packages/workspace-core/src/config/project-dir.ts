/** 项目内的工作台目录：随仓库提交，多台电脑上的同一项目读到同样的配置与图片（docs/architecture/project-model.md §3）。 */
export const PROJECT_DIR = '.mcwb'
/** 项目标记与配置，相对项目根。 */
export const WORKBENCH_PATH = `${PROJECT_DIR}/workbench.json`
/** 封面、背景等图片，相对项目根。 */
export const IMAGES_PATH = `${PROJECT_DIR}/images`
