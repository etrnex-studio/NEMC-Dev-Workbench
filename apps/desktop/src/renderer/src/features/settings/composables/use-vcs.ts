import { onBeforeUnmount, ref } from 'vue'
import type { GithubLoginStart, GithubStatus, GitStatus } from '../../../../../shared/dto/vcs'
import { useRequest } from '../../../composables/use-request'
import { vcsApi } from '../vcs-api'

/** Git 检测：进入页面时检测一次，之后按需重新检测、手动指定或恢复自动查找。 */
export function useGit() {
  const { run } = useRequest()
  const status = ref<GitStatus | null>(null)
  const busy = ref(false)
  let alive = true
  let requestSeq = 0
  onBeforeUnmount(() => {
    alive = false
  })

  async function apply(call: () => ReturnType<typeof vcsApi.detectGit>): Promise<void> {
    const seq = ++requestSeq
    busy.value = true
    try {
      const next = await run(call)
      if (!alive || seq !== requestSeq) return
      status.value = next ?? status.value
    } finally {
      if (alive && seq === requestSeq) busy.value = false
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
  let alive = true
  let requestSeq = 0

  const load = async (): Promise<void> => {
    const seq = ++requestSeq
    const next = await run(vcsApi.githubStatus)
    if (!alive || seq !== requestSeq) return
    status.value = next ?? status.value
  }

  async function login(): Promise<void> {
    const seq = ++requestSeq
    busy.value = true
    try {
      const started = await run(vcsApi.githubLoginStart)
      if (!started) return
      if (!alive || seq !== requestSeq) {
        void vcsApi.githubLoginCancel()
        return
      }
      pending.value = started
      const done = await run(vcsApi.githubLoginWait)
      if (!alive || seq !== requestSeq) return
      if (done) status.value = done
    } finally {
      if (alive && seq === requestSeq) {
        pending.value = null
        busy.value = false
      }
    }
  }

  const cancel = (): void => {
    if (pending.value) void vcsApi.githubLoginCancel()
  }

  async function logout(): Promise<void> {
    const seq = ++requestSeq
    const next = await run(vcsApi.githubLogout)
    if (!alive || seq !== requestSeq) return
    status.value = next ?? status.value
  }

  onBeforeUnmount(() => {
    alive = false
    cancel()
  })
  return { status, pending, busy, load, login, cancel, logout }
}
