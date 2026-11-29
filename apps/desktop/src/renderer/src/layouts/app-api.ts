import type { QuitAction } from '../../../shared/dto/app'
import { invoke } from '../ipc/invoke'

export const appApi = {
  decideQuit: (action: QuitAction) => invoke('app:quit-decide', { action })
}
