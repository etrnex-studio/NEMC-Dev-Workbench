/** 项目列表视图的列：项目（封面、名称与类型）、状态、关系、版本、Git、修改时间。 */
import { h, type VNodeChild } from 'vue'
import { NTag, type DataTableColumns } from 'naive-ui'
import type { ProjectCard } from '../../../../../../shared/dto/projects'
import ProjectCover from '../../../../components/domain/ProjectCover.vue'
import { HEALTH_TONES, typeKey } from '../../labels'
import { projectTime, type RelationCounts } from '../../project-filters'
import { platformOf, STATUS_TONES, type PlatformMap } from '../../project-platform'
import { relativeLabel } from '../../project-time'
import RelationChip from '../RelationChip.vue'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface ColumnContext {
  readonly t: Translate
  readonly now: number
  readonly platform: PlatformMap
  readonly rel: (id: string) => RelationCounts
}

function projectCell(p: ProjectCard, t: Translate): VNodeChild {
  return h('div', { class: 'pcell' }, [
    h(ProjectCover, { iconUrl: p.iconUrl, name: p.name, type: p.type, size: 32 }),
    h('div', { class: 'pcell__text' }, [
      h('div', { class: 'pcell__name', title: p.name }, [h('span', p.name)]),
      h('div', { class: 'pcell__sub' }, t(typeKey(p.type)))
    ])
  ])
}

function statusCell(p: ProjectCard, c: ColumnContext): VNodeChild {
  if (p.health !== 'ok') {
    return h(NTag, { size: 'small', bordered: false, type: HEALTH_TONES[p.health] }, () =>
      c.t(`projects.health.${p.health}`)
    )
  }
  const info = platformOf(p, c.platform)
  if (info) {
    return h(NTag, { size: 'small', bordered: false, type: STATUS_TONES[info.status] }, () =>
      c.t(`listing.status.${info.status}`)
    )
  }
  const key = p.bindingCount ? 'projects.card.statusUnknown' : 'projects.card.unbound'
  return h(NTag, { size: 'small', bordered: false }, () => c.t(key))
}

function relationCell(p: ProjectCard, c: ColumnContext): VNodeChild {
  const r = c.rel(p.id)
  const chips = [
    r.depends
      ? h(RelationChip, { type: 'depends', label: c.t('projects.card.depends', { n: r.depends }) })
      : null,
    r.dependents
      ? h(RelationChip, {
          type: 'depends',
          label: c.t('projects.card.dependents', { n: r.dependents })
        })
      : null,
    r.missing
      ? h(NTag, { size: 'small', bordered: false, type: 'warning' }, () =>
          c.t('projects.card.missingDeps', { n: r.missing })
        )
      : null
  ].filter(Boolean)
  return chips.length ? h('span', { class: 'rcell' }, chips) : h('span', { class: 'muted' }, '-')
}

function gitCell(p: ProjectCard, t: Translate): VNodeChild {
  const git = p.git
  if (!git?.isRepo) return h('span', { class: 'muted' }, t('projects.list.noRepo'))
  const branch = git.branch ?? t('projects.list.noBranch')
  return h('span', { class: 'gcell' }, [
    h('span', { class: 'mono gcell__branch', title: branch }, branch),
    git.changes > 0 ? h('span', { class: 'gcell__dirty' }, `·${git.changes}`) : null
  ])
}

export function projectColumns(c: ColumnContext): DataTableColumns<ProjectCard> {
  const { t } = c
  return [
    {
      key: 'name',
      title: t('projects.columns.project'),
      width: 260,
      render: (p) => projectCell(p, t)
    },
    {
      key: 'status',
      title: t('projects.columns.status'),
      width: 120,
      render: (p) => statusCell(p, c)
    },
    {
      key: 'relations',
      title: t('projects.columns.relations'),
      width: 180,
      render: (p) => relationCell(p, c)
    },
    {
      key: 'version',
      title: t('projects.columns.version'),
      width: 90,
      render: (p) => h('span', { class: 'mono' }, p.version ?? '-')
    },
    { key: 'git', title: t('projects.columns.git'), width: 140, render: (p) => gitCell(p, t) },
    {
      key: 'modified',
      title: t('projects.columns.modified'),
      width: 110,
      render: (p) => relativeLabel(t, projectTime(p), c.now)
    }
  ]
}
