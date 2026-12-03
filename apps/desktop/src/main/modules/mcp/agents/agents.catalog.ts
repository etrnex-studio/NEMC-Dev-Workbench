/**
 * 支持一键写入的 Agent：用户级配置文件的位置与条目的写法（核对于各家官方文档）。
 * 只支持 stdio 的写入工作台自带的桥；不在这里的 Agent 见 docs/architecture/mcp.md §5。
 */
import { join } from 'node:path'
import { BRIDGE_FLAG, BRIDGE_TOKEN_ENV, BRIDGE_URL_FLAG } from '@workbench/mcp-server'
import type { AgentAcpMode, McpTransport } from '../../../../shared/dto/mcp'

export const SERVER_NAME = 'nemc-workbench'

export interface AgentDirs {
  readonly home: string
  /** Windows 的 %APPDATA%。 */
  readonly appData: string
  /** Windows 的 %LOCALAPPDATA%（用于 Antigravity CLI 等本地安装目录探测）。 */
  readonly localAppData?: string
}

/** 支持本机 ACP 对话的 Agent 描述：可执行名、ACP 启动方式、桥接包与补充安装目录。 */
interface AgentCliSpec {
  readonly commands: readonly string[]
  readonly acpMode: AgentAcpMode
  /** 启动 ACP 子进程时的参数（如 ['--acp'] 或 ['acp']）。 */
  readonly acpArgs: readonly string[]
  /** 官方 ACP 桥接包（bridge 模式下优先找本地桥接命令，否则经 npx 拉起）。 */
  readonly bridgePackage?: string
  readonly bridgeCommands?: readonly string[]
  readonly versionArgs: readonly string[]
  readonly extraDirs?: (dirs: AgentDirs) => readonly string[]
}

/** 启动 stdio 桥的命令：工作台程序与它之前的参数（开发时是 Electron 加应用目录）。 */
export interface BridgeCommand {
  readonly command: string
  readonly args: readonly string[]
}

/** 写进配置的连接信息。 */
export interface ServerEntry {
  readonly url: string
  readonly token: string
  readonly bridge: BridgeCommand
}

type AgentFormat =
  | {
      readonly kind: 'json'
      /** 放服务器条目的顶层键。 */
      readonly key: 'mcpServers' | 'servers'
      readonly entry: (server: ServerEntry) => Readonly<Record<string, unknown>>
    }
  | { readonly kind: 'codex-toml' }

export interface AgentSpec {
  readonly id: string
  readonly name: string
  readonly transport: McpTransport
  /** 这个目录存在即认为装了它。 */
  readonly detect: (dirs: AgentDirs) => string
  readonly file: (dirs: AgentDirs) => string
  readonly format: AgentFormat
  /** 支持本机 CLI 对话时提供；仅 IDE 或桌面客户端时省略。 */
  readonly cli?: AgentCliSpec
}

const headers = (s: ServerEntry) => ({ Authorization: `Bearer ${s.token}` })

/** 多数 Agent 的写法：mcpServers 下的 url 与 headers，可带 type。 */
const mcpServers = (extra: (s: ServerEntry) => Record<string, unknown>): AgentFormat => ({
  kind: 'json',
  key: 'mcpServers',
  entry: (s) => ({ ...extra(s), headers: headers(s) })
})

const http = (s: ServerEntry) => ({ type: 'http', url: s.url })

/** stdio 的写法：启动工作台自带的桥，令牌经环境变量交给它（不出现在命令行上）。 */
const stdio = (s: ServerEntry) => ({
  command: s.bridge.command,
  args: [...s.bridge.args, BRIDGE_FLAG, `${BRIDGE_URL_FLAG}=${s.url}`],
  env: { [BRIDGE_TOKEN_ENV]: s.token }
})

const npmDirs = (d: AgentDirs): readonly string[] => [
  join(d.appData, 'npm'),
  join(d.home, '.local', 'bin')
]

const localAppDataOf = (d: AgentDirs): string => d.localAppData ?? join(d.home, 'AppData', 'Local')

export const AGENTS: readonly AgentSpec[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    transport: 'http',
    detect: (d) => join(d.home, '.claude'),
    file: (d) => join(d.home, '.claude.json'),
    format: mcpServers(http),
    cli: {
      commands: ['claude'],
      acpMode: 'bridge',
      acpArgs: [],
      bridgePackage: '@agentclientprotocol/claude-agent-acp',
      bridgeCommands: ['claude-agent-acp'],
      versionArgs: ['--version'],
      extraDirs: (d) => [join(d.home, '.claude', 'local'), ...npmDirs(d)]
    }
  },
  {
    id: 'codex',
    name: 'Codex',
    transport: 'http',
    detect: (d) => join(d.home, '.codex'),
    file: (d) => join(d.home, '.codex', 'config.toml'),
    format: { kind: 'codex-toml' },
    cli: {
      commands: ['codex'],
      acpMode: 'bridge',
      acpArgs: [],
      bridgePackage: '@agentclientprotocol/codex-acp',
      bridgeCommands: ['codex-acp'],
      versionArgs: ['--version'],
      extraDirs: npmDirs
    }
  },
  {
    id: 'cursor',
    name: 'Cursor',
    transport: 'http',
    detect: (d) => join(d.home, '.cursor'),
    file: (d) => join(d.home, '.cursor', 'mcp.json'),
    format: mcpServers((s) => ({ url: s.url }))
  },
  {
    id: 'cursor-agent',
    name: 'Cursor Agent CLI',
    transport: 'http',
    detect: (d) => join(d.home, '.cursor'),
    file: (d) => join(d.home, '.cursor', 'mcp.json'),
    format: mcpServers((s) => ({ url: s.url })),
    cli: {
      commands: ['cursor-agent'],
      acpMode: 'native',
      acpArgs: ['acp'],
      versionArgs: ['--version'],
      extraDirs: npmDirs
    }
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    transport: 'http',
    detect: (d) => join(d.home, '.config', 'opencode'),
    file: (d) => join(d.home, '.config', 'opencode', 'opencode.json'),
    format: mcpServers((s) => ({ type: 'remote', url: s.url })),
    cli: {
      commands: ['opencode'],
      acpMode: 'native',
      acpArgs: ['acp'],
      versionArgs: ['--version'],
      extraDirs: (d) => [join(d.home, '.opencode', 'bin'), ...npmDirs(d)]
    }
  },
  {
    id: 'vscode',
    name: 'VS Code',
    transport: 'http',
    detect: (d) => join(d.appData, 'Code', 'User'),
    file: (d) => join(d.appData, 'Code', 'User', 'mcp.json'),
    format: { kind: 'json', key: 'servers', entry: (s) => ({ ...http(s), headers: headers(s) }) }
  },
  {
    id: 'copilot-cli',
    name: 'GitHub Copilot CLI',
    transport: 'http',
    detect: (d) => join(d.home, '.copilot'),
    file: (d) => join(d.home, '.copilot', 'mcp-config.json'),
    format: mcpServers((s) => ({ ...http(s), tools: ['*'] })),
    cli: {
      commands: ['copilot'],
      acpMode: 'native',
      acpArgs: ['--acp'],
      versionArgs: ['--version'],
      extraDirs: npmDirs
    }
  },
  {
    id: 'windsurf',
    name: 'Windsurf',
    transport: 'http',
    detect: (d) => join(d.home, '.codeium', 'windsurf'),
    file: (d) => join(d.home, '.codeium', 'windsurf', 'mcp_config.json'),
    format: mcpServers((s) => ({ serverUrl: s.url }))
  },
  {
    id: 'gemini',
    name: 'Gemini CLI',
    transport: 'http',
    detect: (d) => join(d.home, '.gemini'),
    file: (d) => join(d.home, '.gemini', 'settings.json'),
    format: mcpServers((s) => ({ httpUrl: s.url })),
    cli: {
      commands: ['gemini'],
      acpMode: 'native',
      acpArgs: ['--acp'],
      versionArgs: ['--version'],
      extraDirs: npmDirs
    }
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    transport: 'http',
    detect: (d) => join(d.home, '.gemini', 'antigravity'),
    file: (d) => join(d.home, '.gemini', 'config', 'mcp_config.json'),
    format: mcpServers((s) => ({ url: s.url })),
    cli: {
      commands: ['agy'],
      acpMode: 'native',
      acpArgs: ['acp'],
      versionArgs: ['--version'],
      extraDirs: (d) => [
        join(localAppDataOf(d), 'agy', 'bin'),
        join(localAppDataOf(d), 'Programs', 'Antigravity', 'bin'),
        join(d.home, '.antigravity', 'bin'),
        ...npmDirs(d)
      ]
    }
  },
  {
    id: 'cline',
    name: 'Cline',
    transport: 'http',
    detect: (d) => join(d.home, '.cline'),
    file: (d) => join(d.home, '.cline', 'data', 'settings', 'cline_mcp_settings.json'),
    // 不写 type 时 Cline 按 SSE 连接
    format: mcpServers((s) => ({ type: 'streamableHttp', url: s.url, disabled: false }))
  },
  {
    id: 'kiro',
    name: 'Kiro',
    transport: 'http',
    detect: (d) => join(d.home, '.kiro'),
    file: (d) => join(d.home, '.kiro', 'settings', 'mcp.json'),
    format: mcpServers((s) => ({ url: s.url }))
  },
  {
    id: 'qoder',
    name: 'Qoder',
    transport: 'http',
    detect: (d) => join(d.home, '.qoder'),
    file: (d) => join(d.home, '.qoder', 'settings.json'),
    format: mcpServers(http)
  },
  {
    id: 'claude-desktop',
    name: 'Claude Desktop',
    transport: 'stdio',
    detect: (d) => join(d.appData, 'Claude'),
    file: (d) => join(d.appData, 'Claude', 'claude_desktop_config.json'),
    format: { kind: 'json', key: 'mcpServers', entry: stdio }
  },
  {
    id: 'codebuddy',
    name: 'CodeBuddy CLI',
    transport: 'http',
    detect: (d) => join(d.home, '.codebuddy'),
    file: (d) => join(d.home, '.codebuddy', '.mcp.json'),
    format: mcpServers(http),
    cli: {
      commands: ['codebuddy'],
      acpMode: 'native',
      acpArgs: ['--acp'],
      versionArgs: ['--version'],
      extraDirs: npmDirs
    }
  }
]

/** 复制到剪贴板的通用配置：http 给支持 Streamable HTTP 的客户端，stdio 给只支持本地命令的客户端。 */
export function genericConfig(s: ServerEntry, transport: McpTransport): string {
  const entry = transport === 'stdio' ? stdio(s) : { ...http(s), headers: headers(s) }
  return JSON.stringify({ mcpServers: { [SERVER_NAME]: entry } }, null, 2)
}
