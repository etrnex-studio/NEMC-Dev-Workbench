import { invoke } from '../../ipc/invoke'

/** 版本控制设置（Git 与 GitHub）的 IPC 调用；组件只通过这里访问主进程。 */
export const vcsApi = {
  detectGit: () => invoke('git:detect', null),
  chooseGitPath: () => invoke('git:choose-path', null),
  resetGitPath: () => invoke('git:reset-path', null),
  githubStatus: () => invoke('github:status', null),
  githubLoginStart: () => invoke('github:login-start', null),
  githubLoginWait: () => invoke('github:login-wait', null),
  githubLoginCancel: () => invoke('github:login-cancel', null),
  githubLogout: () => invoke('github:logout', null),
  openExternal: (url: string) => invoke('app:open-external', { url })
}
