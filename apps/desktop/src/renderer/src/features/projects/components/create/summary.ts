/** 确认步的摘要：每种方式的说明行、将要创建或写入的文件树与提示（纯函数）。 */
import { isWorldType } from '@workbench/shared'
import { typeKey } from '../../labels'
import { packsOf, type TemplateModel } from './template-form'
import { renderTree, type TreeNode } from './tree-preview'
import { choiceKey, type WorldSettingsForm } from './world-settings'
import type { ArchiveModel } from './use-archive-plan'
import type { CreateMethod, RegisterModel } from './use-create-wizard'

export type Translate = (key: string, values?: Record<string, unknown>) => string

interface SummaryRow {
  readonly label: string
  readonly value: string
  readonly mono?: boolean
}

interface Summary {
  readonly rows: readonly SummaryRow[]
  readonly tree: string
  readonly notes: readonly string[]
}

interface SummarySource {
  readonly method: CreateMethod | null
  readonly template: TemplateModel
  readonly register: RegisterModel
  readonly clone: { readonly url: string }
  readonly archive: ArchiveModel
}

const EMPTY: Summary = { rows: [], tree: '', notes: [] }

const row = (t: Translate, key: string, value: string): SummaryRow => ({
  label: t(`projects.create.confirm.${key}`),
  value
})

/** 路径、地址、标识符等用等宽字体显示的行。 */
const monoRow = (t: Translate, key: string, value: string): SummaryRow => ({
  ...row(t, key, value),
  mono: true
})

const packNode = (name: string): TreeNode => ({ name, children: [{ name: 'manifest.json' }] })
/** 项目内的工作台目录：标记与配置，以及封面等图片。 */
const markerNode = (note: string, images = false): TreeNode => ({
  name: '.mcwb/',
  note,
  children: [{ name: 'workbench.json' }, ...(images ? [{ name: 'images/' }] : [])]
})

/** 模板生成的包与世界：世界类项目的项目根就是世界目录，包在 behavior_packs/、resource_packs/ 容器里。 */
function templateNodes(m: TemplateModel, t: Translate): TreeNode[] {
  const packs = packsOf(m)
  const lists: TreeNode[] = [
    { name: 'world_behavior_packs.json', note: t('projects.create.tree.packLists') },
    { name: 'world_resource_packs.json' }
  ]
  if (!isWorldType(m.type)) {
    return [
      ...(packs.behavior ? [packNode('behavior_pack/')] : []),
      ...(packs.resource ? [packNode('resource_pack/')] : []),
      ...lists
    ]
  }
  return [
    { name: 'behavior_packs/', children: [packNode(`${m.namespace}_bp/`)] },
    { name: 'resource_packs/', children: [packNode(`${m.namespace}_rp/`)] },
    { name: 'db/', note: t('projects.create.tree.db') },
    { name: 'level.dat', note: t('projects.create.tree.level') },
    { name: 'level.dat_old' },
    { name: 'levelname.txt' },
    ...lists
  ]
}

/** 世界设置写成一行：游戏模式 · 难度 · 世界类型 · 种子 · 作弊。 */
function worldText(w: WorldSettingsForm, t: Translate): string {
  const seed = w.seed.trim()
  return [
    t(choiceKey('gameType', w.gameType)),
    t(choiceKey('difficulty', w.difficulty)),
    t(choiceKey('generator', w.generator)),
    seed ? t('projects.create.confirm.seed', { seed }) : t('projects.create.confirm.seedRandom'),
    t(`projects.create.confirm.${w.cheats ? 'cheatsOn' : 'cheatsOff'}`)
  ].join(' · ')
}

function templateSummary(m: TemplateModel, t: Translate): Summary {
  const packs = packsOf(m)
  const packNames = [
    packs.behavior ? t('projects.create.template.behavior') : '',
    packs.resource ? t('projects.create.template.resource') : ''
  ].filter(Boolean)
  const nodes: TreeNode[] = [
    ...(m.initGit ? [{ name: '.git/', note: t('projects.create.tree.repo') }] : []),
    { name: '.gitignore', note: t('projects.create.tree.ignore') },
    markerNode(t('projects.create.tree.marker')),
    ...templateNodes(m, t)
  ]
  return {
    rows: [
      row(t, 'method', t('projects.create.methods.template.title')),
      row(t, 'name', m.name.trim()),
      row(t, 'type', t(typeKey(m.type))),
      ...(isWorldType(m.type) ? [row(t, 'world', worldText(m.world, t))] : []),
      monoRow(t, 'namespace', m.namespace),
      row(t, 'packs', packNames.join(' · ')),
      row(t, 'location', t('projects.create.confirm.inLibrary')),
      row(t, 'git', t(`projects.create.confirm.${m.initGit ? 'gitInit' : 'gitNone'}`))
    ],
    tree: renderTree(t('projects.create.tree.dir'), nodes),
    notes: [
      t('projects.create.confirm.noteTemplate'),
      ...(isWorldType(m.type) ? [t('projects.create.confirm.noteMap')] : [])
    ]
  }
}

function registerSummary(m: RegisterModel, t: Translate): Summary {
  const plan = m.plan
  if (!plan) return EMPTY
  const init = m.initGit && !plan.alreadyRepo
  const git = plan.alreadyRepo ? 'gitKeep' : init ? 'gitInit' : 'gitNone'
  const marker = plan.alreadyProject ? 'markerKept' : 'marker'
  const nodes: TreeNode[] = [
    markerNode(t(`projects.create.tree.${marker}`)),
    ...(init ? [{ name: '.git/', note: t('projects.create.tree.repo') }] : [])
  ]
  return {
    rows: [
      row(t, 'method', t('projects.create.methods.register.title')),
      row(t, 'name', m.name.trim()),
      row(t, 'type', t(typeKey(m.type ?? plan.type))),
      ...(plan.hasWorld
        ? [row(t, 'world', plan.worldName || t('projects.create.register.world'))]
        : []),
      monoRow(t, 'location', plan.path),
      row(t, 'git', t(`projects.create.confirm.${git}`))
    ],
    tree: renderTree(plan.path, nodes),
    notes: [t('projects.create.confirm.noteRegister')]
  }
}

function cloneSummary(url: string, t: Translate): Summary {
  const nodes: TreeNode[] = [
    { name: '.git/', note: t('projects.create.tree.remoteRepo') },
    markerNode(t('projects.create.tree.marker')),
    { name: '…', note: t('projects.create.tree.repoFiles') }
  ]
  return {
    rows: [
      row(t, 'method', t('projects.create.methods.clone.title')),
      monoRow(t, 'url', url.trim()),
      row(t, 'location', t('projects.create.confirm.inLibrary')),
      row(t, 'git', t('projects.create.confirm.gitClone'))
    ],
    tree: renderTree(t('projects.create.tree.dir'), nodes),
    notes: [t('projects.create.confirm.noteClone')]
  }
}

function importedWorldNodes(hasWorld: boolean, t: Translate): TreeNode[] {
  if (!hasWorld) return []
  return [
    { name: 'db/', note: t('projects.create.tree.worldData') },
    { name: 'level.dat', note: t('projects.create.tree.level') }
  ]
}

function archiveSummary(m: ArchiveModel, platform: boolean, t: Translate): Summary {
  const plan = m.plan
  if (!plan) return EMPTY
  const method = platform ? 'platform' : 'archive'
  const nodes: TreeNode[] = [
    ...(m.initGit ? [{ name: '.git/', note: t('projects.create.tree.repo') }] : []),
    markerNode(t('projects.create.tree.marker'), platform),
    ...importedWorldNodes(plan.hasWorld, t),
    ...plan.packs.map((p) => packNode(`${p.path === '.' ? p.name || '.' : p.path}/`))
  ]
  return {
    rows: [
      row(t, 'method', t(`projects.create.methods.${method}.title`)),
      ...(m.component ? [monoRow(t, 'component', `${m.component.name} · ${m.component.id}`)] : []),
      monoRow(t, 'file', plan.fileName),
      row(t, 'name', m.name.trim()),
      row(t, 'type', t(typeKey(m.type ?? plan.type))),
      ...(plan.hasWorld
        ? [row(t, 'world', plan.worldName || t('projects.create.register.world'))]
        : []),
      row(t, 'location', t('projects.create.confirm.inLibrary')),
      row(t, 'git', t(`projects.create.confirm.${m.initGit ? 'gitInit' : 'gitNone'}`))
    ],
    tree: renderTree(t('projects.create.tree.dir'), nodes),
    notes: [t(`projects.create.confirm.note${platform ? 'Platform' : 'Archive'}`)]
  }
}

export function summaryOf(source: SummarySource, t: Translate): Summary {
  if (source.method === 'archive' || source.method === 'platform') {
    return archiveSummary(source.archive, source.method === 'platform', t)
  }
  if (source.method === 'template') return templateSummary(source.template, t)
  if (source.method === 'register') return registerSummary(source.register, t)
  if (source.method === 'clone') return cloneSummary(source.clone.url, t)
  return EMPTY
}
