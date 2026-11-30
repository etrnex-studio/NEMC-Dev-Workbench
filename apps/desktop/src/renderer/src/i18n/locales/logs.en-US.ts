/** 日志与调试窗口的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from './zh-CN'

const logs: MessageSchema['logs'] = {
  title: 'Logs & debugging',
  sources: 'Log sources',
  pin: 'Pin window on top',
  unpin: 'Unpin window',
  sider: {
    collapse: 'Collapse sidebar',
    expand: 'Expand sidebar',
    shortcut: 'Ctrl+B'
  },
  noSources: 'No logs yet. Once you start a dev test, its log output is captured here.',
  pick: 'Pick an instance or a saved log on the left',
  history: 'Saved log',
  dismiss: 'Remove from the list (the log file is kept)',
  states: {
    starting: 'Starting',
    ready: 'In world',
    unavailable: 'Running',
    exited: 'Ended',
    lost: 'Disconnected'
  },
  search: 'Find (Enter next, Shift+Enter previous)',
  invalidRegex: 'Invalid regex',
  tools: {
    syntax: 'Syntax colors (turn off to save effort on very large logs)',
    caseSensitive: 'Match case',
    regex: 'Use regular expression',
    prev: 'Previous',
    next: 'Next',
    errorsOnly: 'Errors only',
    onlyMatches: 'Only matching lines',
    pause: 'Pause following',
    follow: 'Follow newest',
    copy: 'Copy shown lines',
    export: 'Export log file',
    folder: 'Open log folder',
    clear: 'Clear the view (the log file is kept)'
  },
  openSource: 'Open this line in VS Code',
  perf: {
    title: 'Performance',
    pickSource: 'Pick a running instance',
    seconds: '{n} s',
    start: 'Start capture',
    stop: 'Stop early',
    intro:
      'Native profiling captures CPU time per engine function (the Tracy component bundled with MCDK). Play normally while it captures, then browse hotspots, the call tree and the flame graph. Captures are saved in the project.',
    unavailable: 'Native profiling is not available on this computer: {reason}',
    empty: 'Pick an instance and a duration, then start the capture.',
    historyOnly: '{name} (captures only)',
    record: 'Capture',
    partial: '{time} (partial)',
    openTracy: 'Open in Tracy Profiler',
    loading: 'Reading the results…',
    search: 'Filter by function or source file',
    thread: 'Pick a thread',
    views: {
      hotspots: 'Hotspots',
      calltree: 'Call tree',
      flame: 'Flame graph',
      threads: 'Threads'
    },
    cols: {
      name: 'Function',
      location: 'Location',
      thread: 'Thread',
      calls: 'Calls',
      self: 'Self',
      total: 'Total',
      mean: 'Mean',
      max: 'Max'
    },
    flame: {
      all: 'All',
      hint: 'Width is the share of total time. Click to zoom in; click again or use the path above to go back.'
    },
    states: {
      created: 'Created',
      starting: 'Starting',
      running: 'Capturing',
      finalizing: 'Finalizing',
      persisting: 'Saving',
      completed: 'Completed',
      failed: 'Failed',
      aborted: 'Aborted',
      discarded: 'Discarded',
      cleanup_pending: 'Cleanup pending'
    }
  },
  ui: {
    pickScreen: 'Pick a screen',
    refresh: 'Refresh',
    intro:
      'Lists the screens open in the game. Expand controls level by level; select one to see its properties.',
    noRoots:
      'No expandable root control was found on this screen. A mod’s custom screen can be inspected only while it is open in the game.'
  },
  reloadMenu: 'Live reload',
  reloadKinds: {
    scripts: 'Reload scripts',
    resources: 'Reload resources',
    shaders: 'Reload shaders',
    materials: 'Reload materials',
    particles: 'Reload particles'
  },
  reentering: 'Re-entering the world',
  reentered: 'Back in the world',
  perfMenu: 'Performance',
  perfKinds: { native: 'Native profiling', tracy: 'Tracy Profiler' },
  tracyLive: 'Tracy Profiler opened and connected to the game on port {port}',
  tracyPick:
    'The game listens on several Tracy ports. Tracy Profiler is open; pick this game from its list.',
  stop: 'Stop',
  stopped: 'Stopped',
  reloaded: {
    scripts: 'Scripts reloaded',
    resources: 'Resources reloaded; re-entering the world',
    shaders: '{n} shaders reloaded',
    materials: '{n} materials reloaded',
    particles: '{n} particles reloaded'
  },
  reloadFailed: 'Reload failed',
  copied: '{n} lines copied',
  exported: 'Exported',
  noLines: 'No log lines',
  debug: {
    pages: { code: 'Run code', ui: 'JSON UI' },
    toggle: 'Live debug',
    title: 'Live debug',
    close: 'Close',
    sides: { client: 'Client', server: 'Server' },
    placeholder:
      'Enter code. An expression returns its value; multi-line statements can assign _result to return a value.',
    hint: 'Ctrl+Enter to run',
    run: 'Run',
    saveSnippet: 'Save as snippet',
    snippets: 'Snippets ({n})',
    noSnippets:
      'No snippets yet. Write some code and click “Save as snippet”; the first line becomes its name.',
    removeSnippet: 'Delete',
    notReady: 'Code runs once the instance has entered the world',
    results: 'Results',
    noResults: 'Results appear here, newest first.',
    clear: 'Clear',
    duration: '{ms} ms',
    emptyOutput: '(no return value)'
  },
  status: {
    lines: '{shown} of {total} lines shown',
    errors: '{n} errors',
    dropped: '{n} earlier lines are not in memory; see the log file for everything'
  }
}

export default logs
