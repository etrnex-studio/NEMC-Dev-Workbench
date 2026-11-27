/** 模拟审查各规则的说明与差异表，并入 review：机器翻译，未经人工复审，不确定准确性。 */
export default {
  rules: {
    'name-non-ascii': 'File or folder name contains non-ASCII characters: {name}',
    'mcp-file': 'The package contains compiled .mcp files',
    'type-folder-missing': {
      behavior: 'Behavior pack {pack} has no {folder}/ type folder',
      resource: 'Resource pack {pack} has no {folder}/ type folder'
    },
    'unrecognized-folder': '{folder}/ has neither a type folder nor a manifest.json',
    'resource-has-entities':
      'Resource pack {pack} has an entities/ folder, so by type folders it is recognized as a behavior pack',
    'root-extra-files': 'Where the packs are placed there are files other than folders: {name}',
    'resource-pack-folder': 'A folder named resource_pack sits next to the manifest.json of {pack}',
    'world-root': 'The archive has {count} top-level entries instead of a single world folder',
    'world-file-missing': 'The world is missing {name}',
    'level-dat-unreadable': 'level.dat cannot be read as NBT',
    'addon-has-level': 'The package contains level.dat',
    'structures-depth': 'A path under structures/ is {depth} levels deep, more than 2',
    'manifest-missing': 'Behavior pack {pack} has entities/ but no manifest.json',
    'min-engine-version': {
      missing: 'The manifest of {pack} has no min_engine_version',
      low: 'The min_engine_version of {pack} is {version}, lower than 1.18.0'
    },
    'manifest-encoding': {
      encoding: 'The manifest.json of {pack} is not UTF-8 encoded',
      comment: 'The manifest.json of {pack} contains /* */ comments'
    },
    'pack-list-mismatch': {
      missing: '{list} does not list the pack with UUID {uuid}',
      version: 'The version of {uuid} in {list} differs from the pack',
      type: '{uuid} in {list} is missing "type": "Addon"',
      unknown: '{uuid} in {list} is not a pack in the world'
    },
    'json-encoding': 'The JSON file is not UTF-8 text',
    'json-parse': {
      syntax: 'JSON parsing failed: {message}',
      encoding:
        'JSON parsing failed: the file is not UTF-8 text (possibly a binary file written by an editor)'
    },
    'json-nonstandard': {
      bom: 'The JSON file starts with a BOM: the game reads it, but a strict JSON parse in the review may reject it',
      comment:
        'The JSON contains comments: the game reads it, but a strict JSON parse in the review may reject it',
      'trailing-comma':
        'The JSON has a trailing comma: the game reads it, but a strict JSON parse in the review may reject it'
    },
    'json-numeric-key': 'Key in the form “namespace:number”: {key}',
    'player-render-controllers':
      'The custom player.entity.json specifies only {count} render_controllers, fewer than 4',
    'audio-not-ogg': 'Audio under sounds/ is in {ext} format, not ogg',
    'ogg-bitrate': 'The nominal bitrate of the ogg is {kbps} kbps, higher than 128 kbps',
    'glyph-size': 'The font texture is {width}×{height}, not 256×256',
    sapi: {
      module: 'The manifest declares a JavaScript script module: {name}',
      dependency: 'The manifest depends on a script API: {name}',
      js: 'The behavior pack contains a JavaScript file: {name}'
    },
    'script-unchecked': {
      path: 'This script was not checked: its path has characters the system code page cannot represent, so Python 2.7 cannot open it',
      other: 'This script was not checked: {reason}'
    },
    'editor-leftover': 'A file left by the editor: {name}',
    'repeated-chars': {
      identifier: 'Name {name} contains more than 5 identical characters in a row',
      file: 'File name {name} contains more than 5 identical characters in a row'
    },
    syntax: 'Python 2.7 compilation failed: {message}',
    'forbidden-call': 'Calls {name}',
    'not-whitelisted': 'Imported {module} is not in the Python module whitelist',
    pylint: '{messageId} {symbol}: {message}'
  },
  gaps: {
    component: {
      explain:
        'It can be imported in the game, but the machine review environment cannot resolve the component packages of any side, and the machine review reported such imports in actual tests',
      suggest:
        'Create components with GetEngineCompFactory() instead of importing modules under component'
    },
    'ui-controls': {
      explain:
        'It can be imported in the game, but the machine review environment cannot resolve the mod.client.ui.controls package',
      suggest: 'Get controls from UI nodes instead of importing modules under controls'
    },
    'view-binder': {
      explain:
        'It is in the whitelist and can be imported in the game, but the machine review environment cannot resolve viewBinder, viewRequest and NativeScreenManager',
      suggest: 'Use interfaces such as clientApi.GetViewBinderCls() instead'
    },
    'missing-module': {
      explain:
        'It can be imported in the game, but the machine review environment lacks this module',
      suggest: 'There is no alternative: the machine review environment lacks this module'
    },
    md5: {
      explain:
        'The local Windows Python 2.7 includes _md5, but the machine review environment does not, and the machine review reported it as unimportable in actual tests',
      suggest: 'Compute MD5 with hashlib'
    }
  }
}
