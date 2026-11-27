/** MCP 服务的界面文本：机器翻译，未经人工复审，不确定准确性。 */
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
    help: 'Allow: runs directly. Ask: confirm each call in a workbench dialog. Off: the agent cannot see the tool. Tools that write to the developer platform can only ask or be off.\nChanges apply immediately and connected agents are told the tool list changed.',
    reset: 'Restore defaults',
    resetConfirm: 'Restore the default permission of every tool.',
    summary: '{total} tools · allow {allow} · ask {ask} · off {deny}',
    mixed: 'Mixed',
    allowLocked: 'Tools that write to the developer platform cannot run directly',
    expand: 'Expand',
    collapse: 'Collapse'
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
  toolNames: {
    workbench_status: {
      title: 'Workbench status',
      desc: 'Whether the account, library, MCDK, dev packs and Tracy are ready'
    },
    projects_list: {
      title: 'List projects',
      desc: 'Type, version, path, Git state and prerequisites of local projects'
    },
    project_detail: {
      title: 'Project details',
      desc: 'Packs and manifest dependencies, prerequisites, Git changes, platform bindings'
    },
    project_add_dependency: {
      title: 'Add a prerequisite',
      desc: 'Writes .mcwb and the manifest dependencies of the packs'
    },
    project_remove_dependency: {
      title: 'Remove a prerequisite',
      desc: 'Also removes it from the manifest dependencies'
    },
    project_update_info: {
      title: 'Edit project info',
      desc: 'Name, description and tags (.mcwb)'
    },
    project_update_packs: {
      title: 'Edit packs and version',
      desc: 'Name, description and version in each manifest'
    },
    project_set_remote: { title: 'Set the Git remote', desc: 'Set or remove origin' },
    project_set_cover: {
      title: 'Set the project cover',
      desc: 'Pack icon, preset gradient or platform item icon'
    },
    project_review: {
      title: 'Simulated review',
      desc: 'Check the package a push would upload, following the inferred review flow'
    },
    project_review_result: {
      title: 'Simulated review result',
      desc: 'The last simulated review result and the progress of a running one'
    },
    testing_saves: {
      title: 'Test saves',
      desc: 'Saves, run state, snapshots and the MCDK session name'
    },
    testing_launch: { title: 'Launch a test', desc: 'Create or relaunch a test save' },
    testing_stop: { title: 'Stop a test', desc: 'End the running game' },
    testing_reload: {
      title: 'Live reload',
      desc: 'Scripts, resources, shaders, materials and particles'
    },
    testing_logs: {
      title: 'Test logs',
      desc: 'Full session log, errors only or incremental reads'
    },
    testing_execute: { title: 'Run code', desc: 'Run Python 2 code on the client or server' },
    testing_jsonui: { title: 'JSON UI inspector', desc: 'Open screens and the control tree' },
    testing_perf_start: { title: 'Start a profile', desc: 'Native profiling' },
    testing_perf_result: { title: 'Profile results', desc: 'Captures and hotspot functions' },
    testing_snapshot: { title: 'Create a snapshot', desc: "Copy the test save's world" },
    testing_restore: {
      title: 'Restore a snapshot',
      desc: 'Replace the current world with a snapshot'
    },
    testing_delete: {
      title: 'Delete a test save',
      desc: 'Deletes the world, isolated folder and run logs'
    },
    platform_items: {
      title: 'Platform items',
      desc: 'Status, category, pricing and dates of items'
    },
    platform_item_detail: {
      title: 'Item details',
      desc: 'Version, category, tags and description'
    },
    platform_review_feedback: { title: 'Review feedback', desc: 'Feedback from the latest review' },
    platform_player_feedback: { title: 'Player feedback', desc: 'Problem reports from players' },
    platform_comments: { title: 'Player comments', desc: 'Ratings, content and reply state' },
    platform_messages: { title: 'System messages', desc: 'Message list and bodies' },
    platform_developer: {
      title: 'Developer overview',
      desc: 'Level, contribution and credit score'
    },
    platform_reply_feedback: { title: 'Reply to feedback', desc: 'Public reply as the developer' },
    platform_reply_comment: { title: 'Reply to a comment', desc: 'Public reply as the developer' },
    platform_mark_messages_read: {
      title: 'Mark messages read',
      desc: 'Only the listed messages'
    },
    stats_overview: {
      title: 'Data overview',
      desc: 'Diamonds and sales this month and yesterday, incentive fund, item counts'
    },
    stats_daily: {
      title: 'Daily data',
      desc: 'Daily totals of all works or daily metrics per item'
    },
    stats_by_item: {
      title: 'Totals by work',
      desc: 'Purchases, sales and income of each work in a range'
    },
    stats_monthly: {
      title: 'Monthly details',
      desc: 'Diamond flow, sharable flow and developer share per month'
    },
    stats_item: { title: 'Item data', desc: 'Comparison with similar works and rating' },
    stats_refunds: { title: 'Refund analysis', desc: 'Refunds and refund reasons per work' },
    stats_performance: {
      title: 'Online performance',
      desc: 'Loading, frame rate, memory and stalling functions on players’ devices'
    },
    income_settlements: {
      title: 'Income settlements',
      desc: 'Monthly settlement records and income details (CNY)'
    },
    income_orders: {
      title: 'Order statistics',
      desc: "An item's orders, daily totals and refunds"
    },
    docs_search: {
      title: 'Search developer docs',
      desc: 'Search titles and headings of the official docs'
    },
    docs_search_text: {
      title: 'Full-text search developer docs',
      desc: "Find a keyword in the docs' text through the official site's search"
    },
    docs_read: { title: 'Read developer docs', desc: 'Read an official docs page online' }
  },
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
