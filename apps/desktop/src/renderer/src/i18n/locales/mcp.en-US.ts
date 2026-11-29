/** MCP 服务的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import toolNames from './mcp-tools.en-US'

export default {
  server: {
    title: 'MCP server',
    help: 'Lets agents use the workbench over MCP: local projects, test saves and debugging of the running game, developer platform data, and online search of the developer docs.\nThe server only listens on this computer; the workbench must stay open while an agent uses it.',
    states: { running: 'Running', stopped: 'Off', error: 'Failed to start' },
    enable: 'Enable the MCP server',
    url: 'Address',
    port: 'Port',
    applyPort: 'Apply',
    portSaved: 'Port updated; agent configurations already written need updating',
    token: 'Access token',
    tokenSaved: 'Stored encrypted',
    tokenHint:
      'The token stays on this computer and is only written into agent configuration files or handed out through “Copy connection config”; it is never shown.',
    copy: 'Copy connection config',
    copyAs: {
      http: 'HTTP (most agents)',
      stdio: 'stdio (agents that only run local commands)'
    },
    copied: 'Connection config (including the token) copied to the clipboard',
    rotate: 'Change token',
    rotateConfirm:
      'The old token stops working immediately, connected agents are disconnected, and agent configurations need to be written again.',
    rotated: 'Token changed',
    clients: 'Agents that connected',
    noClients: 'None yet',
    unnamed: 'Unknown client',
    calls: '{n} calls',
    connected: 'Connected',
    idle: 'Last active {time}'
  },
  calls: {
    title: 'Recent calls',
    help: 'Tool calls from agents during this run (up to 50)',
    summary: '{n} calls · latest: {tool} ({time})',
    empty: 'No calls yet.',
    ms: '{ms} ms',
    outcomes: {
      ok: 'Done',
      failed: 'Failed',
      invalid: 'Bad arguments',
      disabled: 'Disabled',
      denied: 'Denied',
      timeout: 'Timed out',
      busy: 'Too many waiting',
      accountChanged: 'Account switched'
    }
  },
  agents: {
    title: 'Write agent configuration',
    help: "Writes this server's address and token into each agent's user-level configuration; afterwards start a new session or reload MCP in the agent.\nAgents that only support stdio need the bridge, which forwards to the running workbench; no tools are shown while the workbench is not running.\nOther clients can copy the connection config and add it by hand.",
    summary: 'Written {installed} · detected {detected} / {total}',
    outdatedCount: '{n} need updating',
    status: { installed: 'Written', outdated: 'Needs update', absent: 'Not written' },
    notDetected: 'Not detected',
    bridge: 'Via workbench bridge',
    notDetectedHint: 'Its configuration folder was not found on this computer',
    install: 'Write',
    update: 'Update',
    remove: 'Remove',
    installed: 'Written to the {name} configuration',
    removed: 'Removed from the {name} configuration'
  },
  tools: {
    title: 'Tools and permissions',
    help: 'Allow: runs directly. Ask: confirm each call in a workbench dialog. Off: the agent cannot see the tool. Platform writes and restricted high-risk tools can only ask or be off unless "Force unlock permissions" is enabled.\nChanges apply immediately and connected agents are told the tool list changed.',
    reset: 'Restore defaults',
    resetConfirm: 'Restore the default permission of every tool.',
    summary: '{total} tools · allow {allow} · ask {ask} · off {deny}',
    mixed: 'Mixed',
    allowLocked:
      'Restricted high-risk tools cannot run directly unless Force unlock permissions is enabled',
    expand: 'Expand',
    collapse: 'Collapse'
  },
  unrestricted: {
    title: 'Force unlock permissions',
    desc: 'Unlocks all restricted tools and disables main-window confirmation popups (all enabled tools run directly).',
    activeTag: 'Unlocked',
    banner:
      'Force unlock permissions is active: Allow is unlocked for all high-risk tools and main-window confirmation popups are bypassed. Only enable this if you fully trust connected agents; you bear all risks.',
    dialogTitle: 'Enable force unlock permissions',
    alertTitle: 'High-risk confirmation',
    alertBody:
      'Enabling this disables secondary MCP confirmation protections in the workbench. You bear all consequences and risks.',
    pointUnlock:
      'Unlocks "Allow" for all restricted tools (platform uploads/reviews/publishing/promotions, MCDK CLI passthrough, project deletion, Git push, etc.).',
    pointNoPopup:
      'Disables all main-window MCP confirmation dialogs; any tool not set to Off runs immediately.',
    pointUserRisk:
      'You bear all risks to your account, published items, promotion submissions, and local files. You can turn this off here at any time.',
    confirm: 'I understand the risks, force unlock',
    confirmLocked: 'Read the warning ({seconds}s)',
    enabledToast: 'Force unlock permissions enabled',
    disabledToast: 'Force unlock permissions disabled; restricted tools are protected again'
  },
  groups: {
    workbench: 'Workbench',
    projects: 'Projects',
    testing: 'Dev testing',
    platform: 'Developer platform',
    data: 'Data and income',
    docs: 'Developer docs'
  },
  risks: {
    read: 'Read only',
    local: 'Local test',
    write: 'Local change',
    platform: 'Platform write'
  },
  permissions: { allow: 'Allow', ask: 'Ask', deny: 'Off' },
  toolNames,
  args: {
    projectId: 'Project',
    dependencyProjectId: 'Prerequisite',
    saveId: 'Test save',
    snapshotId: 'Snapshot',
    feedbackId: 'Feedback',
    commentId: 'Comment',
    messageIds: 'Messages',
    content: 'Content',
    code: 'Code',
    side: 'Side',
    name: 'Name',
    description: 'Description',
    tags: 'Tags',
    version: 'Version',
    packs: 'Packs',
    url: 'URL',
    source: 'Source',
    preset: 'Preset',
    componentId: 'Item',
    itemId: 'Item',
    itemIds: 'Items',
    from: 'From',
    to: 'To',
    tab: 'Category',
    kind: 'Category',
    metrics: 'Metrics',
    settlementId: 'Settlement'
  },
  approval: {
    title: 'An agent wants to run an action',
    lead: '{client} wants to call "{tool}"',
    unknownClient: 'An agent',
    account: 'Runs as developer account: {name}',
    args: 'Arguments',
    noArgs: 'No arguments',
    countdown: 'Denied automatically in {seconds} s',
    queued: '{n} more calls waiting for confirmation',
    allow: 'Allow once',
    deny: 'Deny'
  }
}
