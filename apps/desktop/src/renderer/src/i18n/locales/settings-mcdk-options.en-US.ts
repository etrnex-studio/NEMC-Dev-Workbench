/** 设置 › 开发套件 › MCDK 设置，并入 settings.mcdkOptions：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from './zh-CN'

const mcdkOptions: MessageSchema['settings']['mcdkOptions'] = {
  title: 'MCDK settings',
  desc: 'Written into each save’s config when a test starts; changes apply on the next launch. World type, seed and rules are set when creating a test save. In multi-instance mode MCDK decides how packs are linked and runs the MCP service, so those are not here.',
  reset: 'Restore defaults',
  resetConfirm:
    'Restore all MCDK settings to defaults (plugin declarations and skin are cleared too)?',
  resetDone: 'Defaults restored',
  sections: {
    launch: 'Launch and logs',
    hotReload: 'Hot reload',
    keys: 'Shortcuts',
    player: 'Player',
    window: 'Game window',
    experiments: 'Experimental gameplay',
    debuggers: 'Debuggers',
    netease: 'NetEase features',
    plugins: 'C++ plugins'
  },
  fields: {
    autoJoin: {
      label: 'Enter the world automatically',
      hint: 'When off, the game stays on the main menu'
    },
    background: {
      label: 'Background mode',
      hint: 'The game window does not steal focus: if it jumps to the front while starting or entering a world, it is sent back (not while you are using the keyboard or mouse). Always-on-top is ignored.'
    },
    debugMod: {
      label: 'Attach the debug mod',
      hint: 'Adds in-game hot reload shortcuts and prefixes Python output with [Python]'
    },
    logProtocol: { label: 'Log source', hint: 'The Safaia protocol is experimental' },
    logProtocols: { stdio: 'Pipe (default)', safaia: 'Safaia protocol (experimental)' },
    hotReload: {
      mods: {
        label: 'Mod scripts',
        hint: 'Reload on save; with several instances one save reloads all of them. When off, use “Reload scripts”'
      },
      ui: {
        label: 'JSON UI',
        hint: 'Reload when the game returns to the foreground after ui changes'
      },
      shaders: {
        label: 'Shaders',
        hint: 'Reload when the game returns to the foreground after shaders change'
      },
      materials: {
        label: 'Materials',
        hint: 'Reload when the game returns to the foreground after materials change'
      },
      particles: {
        label: 'Particles',
        hint: 'Reload when the game returns to the foreground after particles change'
      }
    },
    keys: {
      reload: { label: 'Hot reload', hint: 'R by default' },
      reloadWorld: { label: 'Reload world' },
      reloadAddon: { label: 'Reload add-ons' },
      reloadShaders: { label: 'Reload shaders' },
      global: { label: 'Respond on every screen', hint: 'By default only the HUD responds' }
    },
    keyNote: 'Shortcuts come from the debug mod and do nothing when it is off.',
    keyCapture: 'Press a key',
    keyUnbound: 'Not bound',
    keyValue: '{name} ({code})',
    keyClear: 'Clear',
    playerName: { label: 'Player name', hint: 'Shown in game' },
    skin: { label: 'Skin', hint: 'A png texture; the default skin is used when empty' },
    skinDefault: 'Default skin',
    choose: 'Choose…',
    clear: 'Clear',
    slim: { label: 'Slim model', hint: 'Skin model with thinner arms' },
    window: {
      alwaysOnTop: { label: 'Always on top' },
      hideTitleBar: { label: 'Hide title bar' },
      hideTaskbarIcon: { label: 'Hide taskbar icon' },
      titleBarColor: { label: 'Title bar color', hint: 'System default when off' },
      opacity: { label: 'Window opacity', hint: 'Title bar and content' },
      size: { label: 'Fixed size', hint: 'Width × height' },
      position: { label: 'Fixed position', hint: 'Screen coordinates' },
      corner: { label: 'Lock to a screen corner', hint: 'Overrides the fixed position' }
    },
    corners: {
      none: 'Not locked',
      topLeft: 'Top left',
      topRight: 'Top right',
      bottomLeft: 'Bottom left',
      bottomRight: 'Bottom right'
    },
    experimentsNote:
      'Experiments are written only when a world is created; existing saves keep theirs.',
    experiments: {
      dataDrivenBiomes: { label: 'Data-driven biomes' },
      upcomingCreatorFeatures: { label: 'Upcoming creator features' },
      experimentalCreatorCameras: { label: 'Experimental creator cameras' },
      gametest: { label: 'Beta APIs', hint: 'GameTest framework' },
      deferredTechnicalPreview: {
        label: 'RenderDragon creator features',
        hint: 'Deferred rendering preview'
      }
    },
    debuggersNote: 'Debuggers use fixed ports; enable them for one instance at a time.',
    modpc: {
      label: 'ModPC debugger',
      hint: 'Needs the mcdbg backend; match the port in your editor’s debug config'
    },
    ptvsd: { label: 'ptvsd debugger', hint: 'Python remote debugging' },
    port: 'Port',
    chatExtension: { label: 'Chat extension', hint: 'NetEase’s modified chat screen' },
    pluginsNote:
      'MCDK loads only the plugins declared here. Add plugin paths through the system dialog.',
    noPlugins: 'No plugins declared',
    addDir: 'Add plugin folder…',
    addFile: 'Add library…',
    pluginEnable: 'Enabled',
    pluginId: 'Plugin id',
    pluginIdHint: 'Optional; loading is refused when it does not match the plugin’s own id',
    priority: 'Load order',
    priorityHint: 'Lower loads first',
    pluginConfig: 'Plugin config (JSON)',
    pluginConfigInvalid: 'Must be a JSON object',
    removePlugin: 'Remove'
  }
}

export default mcdkOptions
