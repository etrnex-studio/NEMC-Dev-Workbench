import { onBeforeUnmount, ref } from 'vue'
import type { GithubLoginStart, GithubStatus, GitStatus } from '../../../../../shared/dto/vcs'
import { useRequest } from '../../../composables/use-request'
import { vcsApi } from '../vcs-api'

/** Git 检测：进入页面时检测一次，之后按需重新检测、手动指定或恢复自动查找。 */
export function useGit() {
  const { run } = useRequest()
  const status = ref<GitStatus | null>(null)
  const busy = ref(false)

  async function apply(call: () => ReturnType<typeof vcsApi.detectGit>): Promise<void> {
    busy.value = true
    try {
      status.value = (await run(call)) ?? status.value
    } finally {
      busy.value = false
    }
  }

  return {
    status,
    busy,
    detect: () => apply(vcsApi.detectGit),
    choose: () => apply(vcsApi.chooseGitPath),
    reset: () => apply(vcsApi.resetGitPath)
  }
}

/** GitHub 设备码登录：开始后显示用户码并等待主进程轮询结果；离开页面时取消。 */
export function useGithub() {
  const { run } = useRequest()
  const status = ref<GithubStatus | null>(null)
  const pending = ref<GithubLoginStart | null>(null)
  const busy = ref(false)

  const load = async (): Promise<void> => {
    status.value = (await run(vcsApi.githubStatus)) ?? status.value
  }

  async function login(): Promise<void> {
    busy.value = true
    try {
      const started = await run(vcsApi.githubLoginStart)
      if (!started) return
      pending.value = started
      const done = await run(vcsApi.githubLoginWait)
      if (done) status.value = done
    } finally {
      pending.value = null
      busy.value = false
    }
  }

  const cancel = (): void => {
    if (pending.value) void vcsApi.githubLoginCancel()
  }

  async function logout(): Promise<void> {
    status.value = (await run(vcsApi.githubLogout)) ?? status.value
  }

  onBeforeUnmount(cancel)
  return { status, pending, busy, load, login, cancel, logout }
}
