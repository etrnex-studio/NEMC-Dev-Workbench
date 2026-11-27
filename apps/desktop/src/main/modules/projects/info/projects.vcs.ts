import type { WorkbenchFile } from '@workbench/workspace-core'
import { fail, isOk, ok, type Result } from '@workbench/shared'
import { writeMarker } from '../projects.marker'
import type { PushPlan } from '../packaging/projects.package'
import { accountKey, newSalt } from '../packaging/projects.owner'
import type { ProjectsDeps, RepoPort } from '../projects.ports'
import { recordSourceUuids } from '../packaging/projects.push-uuids'
import { isNested, type LoadedProject } from '../projects.view'

const usable = (p: LoadedProject): Result<WorkbenchFile> =>
  p.workbench
    ? ok(p.workbench)
    : fail('invalid', '项目目录或标记不可用，请先处理', { code: 'project_broken' })

async function needRepo(deps: ProjectsDeps): Promise<Result<RepoPort>> {
  const repo = await deps.repo()
  return repo
    ? ok(repo)
    : fail('invalid', '没有可用的 Git，请先在设置中检测', { code: 'git_missing' })
}

export async function gitInit(deps: ProjectsDeps, project: LoadedProject): Promise<Result<null>> {
  const ready = usable(project)
  const repo = await needRepo(deps)
  if (!isOk(ready)) return ready
  if (!isOk(repo)) return repo
  const status = await repo.value.status(project.dir)
  if (isOk(status) && status.value.isRepo) {
    return fail('invalid', '项目已经在一个 Git 仓库中', { code: 'already_repo' })
  }
  const init = await repo.value.init(project.dir)
  if (!isOk(init)) return init
  const committed = await repo.value.commitAll(project.dir, '初始化仓库')
  return isOk(committed) || committed.code === 'git_clean' ? ok(null) : committed
}

export async function gitCommit(
  deps: ProjectsDeps,
  project: LoadedProject,
  message: string
): Promise<Result<null>> {
  const repo = await needRepo(deps)
  return isOk(repo) ? repo.value.commitAll(project.dir, message) : repo
}

/** 推送当前分支到 origin；远程在 GitHub 上时附带登录令牌。 */
export async function gitPush(deps: ProjectsDeps, project: LoadedProject): Promise<Result<null>> {
  const repo = await needRepo(deps)
  if (!isOk(repo)) return repo
  if (!project.status?.remote) {
    return fail('invalid', '仓库还没有远程（origin）', { code: 'no_remote' })
  }
  const github = /^https:\/\/github\.com\//i.test(project.status.remote)
  return repo.value.push(project.dir, github ? await deps.github.token() : null)
}

/** 在 GitHub 创建仓库、设为 origin 并推送当前分支；令牌只经环境变量交给本次推送。 */
export async function publishGithub(
  deps: ProjectsDeps,
  project: LoadedProject,
  input: { name: string; private: boolean }
): Promise<Result<null>> {
  const ready = usable(project)
  if (!isOk(ready)) return ready
  const repo = await needRepo(deps)
  if (!isOk(repo)) return repo
  const created = await deps.github.createRepo({
    name: input.name,
    private: input.private,
    description: ready.value.description.slice(0, 300)
  })
  if (!isOk(created)) return created
  const remote = await repo.value.setRemote(project.dir, created.value.cloneUrl)
  if (!isOk(remote)) return remote
  deps.logger.info('projects', '已创建 GitHub 仓库并设为远程')
  return repo.value.push(project.dir, await deps.github.token())
}

/** Git 远程地址：https 或 ssh（含 git@host:path 的简写）；不允许带账号密码、本机路径与其他传输方式。 */
function checkRemote(url: string): Result<string> {
  const value = url.trim()
  const scp = /^[A-Za-z0-9._-]+@[A-Za-z0-9.-]+:[A-Za-z0-9._~/-]+$/
  if (scp.test(value) && !value.includes('..')) return ok(value)
  try {
    const parsed = new URL(value)
    const ssh = parsed.protocol === 'ssh:' && parsed.password === ''
    const https = parsed.protocol === 'https:' && !parsed.username && !parsed.password
    if ((ssh || https) && parsed.hostname && parsed.pathname.length > 1) return ok(value)
  } catch {
    // 不是 URL：按下面的失败处理
  }
  return fail('invalid', '远程地址只能是 https 或 ssh 地址，且不能带密码', { code: 'bad_remote' })
}

/** 设置或移除（url 为 null）origin；项目在上层仓库中时不改，免得动到别的项目的仓库。 */
export async function setRemote(
  deps: ProjectsDeps,
  project: LoadedProject,
  url: string | null
): Promise<Result<null>> {
  const repo = await needRepo(deps)
  if (!isOk(repo)) return repo
  const status = project.status
  if (!status?.isRepo) return fail('invalid', '项目还不是 Git 仓库', { code: 'not_repo' })
  if (isNested(status.root, project.dir)) {
    return fail('invalid', '项目位于上层仓库中，请在那个仓库里设置远程', { code: 'nested_repo' })
  }
  if (url === null) return repo.value.removeRemote(project.dir)
  const checked = checkRemote(url)
  return isOk(checked) ? repo.value.setRemote(project.dir, checked.value) : checked
}

async function saveWorkbench(project: LoadedProject, next: WorkbenchFile): Promise<Result<null>> {
  await writeMarker(project.dir, next)
  return ok(null)
}

/**
 * 关联平台组件：绑定记录当前账号的加盐键；项目还没有归属时以当前账号认领。
 * plan 为在工作台中新建这个组件时推送所用的 UUID 设置，连同打包时源码 UUID 的快照一起写入。
 */
export async function bind(
  deps: ProjectsDeps,
  project: LoadedProject,
  input: { componentId: string; plan: PushPlan | null }
): Promise<Result<null>> {
  const { componentId, plan } = input
  const ready = usable(project)
  if (!isOk(ready)) return ready
  const identity = await deps.identity()
  if (!identity) return fail('unauthenticated', '请先登录开发者平台账号', { code: 'signed_out' })
  const file = ready.value
  const owner = file.owner ?? { name: identity.name, salt: newSalt(), accountKey: '' }
  const key = accountKey(owner.salt, identity.platformKey)
  if (file.bindings.some((b) => b.componentId === componentId)) {
    return fail('invalid', '这个组件已经关联过了', { code: 'already_bound' })
  }
  const next: WorkbenchFile = {
    ...file,
    owner: file.owner ?? { ...owner, accountKey: key },
    bindings: [
      ...file.bindings,
      {
        channel: 'pe',
        componentId,
        accountKey: key,
        uuids: plan?.uuids ?? {},
        keepUuids: plan?.keepUuids ?? false
      }
    ]
  }
  return saveWorkbench(project, plan ? recordSourceUuids(next, plan.sourceUuids) : next)
}

export async function unbind(project: LoadedProject, componentId: string): Promise<Result<null>> {
  const ready = usable(project)
  if (!isOk(ready)) return ready
  const bindings = ready.value.bindings.filter((b) => b.componentId !== componentId)
  return saveWorkbench(project, { ...ready.value, bindings })
}
