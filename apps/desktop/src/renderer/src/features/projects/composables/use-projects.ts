import { ref } from 'vue'
import type { Result } from '@workbench/shared'
import type { LibraryStatus } from '../../../../../shared/dto/projects'
import { useLoader, useRequest } from '../../../composables/use-request'
import { projectsApi } from '../projects-api'

/** 项目页：资源库状态与项目列表，以及资源库的确认、选择与打开。 */
export function useProjects() {
  const { run } = useRequest()
  const overview = useLoader(projectsApi.overview)
  const settingUp = ref(false)

  async function setupLibrary(call: () => Promise<Result<LibraryStatus>>): Promise<void> {
    settingUp.value = true
    try {
      if ((await run(call)) !== undefined) await overview.load()
    } finally {
      settingUp.value = false
    }
  }

  return {
    overview: overview.data,
    loading: overview.loading,
    load: overview.load,
    settingUp,
    confirmLibrary: () => setupLibrary(projectsApi.libraryConfirm),
    chooseLibrary: () => setupLibrary(projectsApi.libraryChoose),
    openLibrary: () => void run(projectsApi.libraryOpen)
  }
}
