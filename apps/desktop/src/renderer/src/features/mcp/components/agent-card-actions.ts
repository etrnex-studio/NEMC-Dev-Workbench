/** 单个 Agent / CLI 卡片的主动作与更多菜单构建：按状态返回唯一主操作与下拉菜单项。 */
import type { DropdownOption } from 'naive-ui'
import type { McpAgentView } from '../../../../../shared/dto/mcp'

export interface AgentCardPrimaryAction {
  readonly label: string
  readonly primary: boolean
  readonly disabled: boolean
  readonly key: 'path' | 'installAndMark' | 'toggleMark' | 'setDefault' | 'install'
}

export function resolvePrimaryAction(
  agent: McpAgentView,
  disabled: boolean,
  t: (key: string) => string
): AgentCardPrimaryAction | null {
  if (agent.cli) {
    if (!agent.detected) {
      return { label: t('mcp.agents.setPathAction'), primary: false, disabled, key: 'path' }
    }
    if (agent.status !== 'installed') {
      const k =
        agent.status === 'outdated' ? 'mcp.agents.updateAndMark' : 'mcp.agents.installAndMark'
      return { label: t(k), primary: true, disabled, key: 'installAndMark' }
    }
    if (!agent.cli.marked) {
      return { label: t('mcp.agents.markCli'), primary: true, disabled, key: 'toggleMark' }
    }
    if (!agent.cli.isDefault) {
      return { label: t('mcp.agents.setDefaultCli'), primary: false, disabled, key: 'setDefault' }
    }
    return null
  }
  if (agent.status === 'installed') return null
  return {
    label: t(agent.status === 'outdated' ? 'mcp.agents.update' : 'mcp.agents.install'),
    primary: true,
    disabled: !agent.detected || disabled,
    key: 'install'
  }
}

export function buildAgentMenuOptions(
  agent: McpAgentView,
  t: (key: string) => string
): DropdownOption[] {
  const items: DropdownOption[] = []
  if (agent.cli) {
    items.push({ key: 'probe', label: t('mcp.agents.menu.probeCli') })
    items.push({ key: 'path', label: t('mcp.agents.menu.customPath') })
    if (agent.detected && agent.status !== 'installed') {
      items.push({ key: 'installOnly', label: t('mcp.agents.menu.installOnly') })
    }
    if (agent.cli.marked && !agent.cli.isDefault) {
      items.push({ key: 'setDefault', label: t('mcp.agents.setDefaultCli') })
    }
    if (agent.cli.marked) items.push({ key: 'unmark', label: t('mcp.agents.unmarkCli') })
  }
  if (agent.status !== 'absent') {
    if (items.length > 0) items.push({ type: 'divider', key: 'div-remove' })
    items.push({ key: 'remove', label: t('mcp.agents.menu.removeMcp') })
  }
  return items
}
