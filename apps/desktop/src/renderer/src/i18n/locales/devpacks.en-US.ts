/** 开发包页与侧栏提示的界面文本：机器翻译，未经人工复审，不确定准确性。 */
export default {
  intro:
    'Dev packs are development game clients for testing; new versions must be downloaded in MC Studio. The workbench does not offer online updates yet.',
  hint: { none: 'Not installed', update: 'Update!', attention: 'Check' },
  actions: {
    rescan: 'Rescan',
    addDir: 'Add folder',
    removeDir: 'Remove from list',
    setDefault: 'Set as default',
    resetDefault: 'Use automatic choice',
    openFolder: 'Open folder',
    verify: 'Verify integrity',
    cancel: 'Cancel',
    launch: 'Launch',
    more: 'More actions',
    openStudio: 'Open MC Studio',
    checkInStudio: 'Check for updates in MC Studio',
    useVersion: 'Use {version}'
  },
  overview: {
    title: 'Overview',
    defaultVersion: 'Default version',
    auto: 'Automatic',
    autoDesc: 'Uses the newest complete version unless one is chosen',
    noDefault: 'No complete version available',
    updates: 'Updates',
    officialLatest: 'Latest official version',
    officialUnknown:
      'The latest official version cannot be fetched automatically; MC Studio checks and downloads after you sign in',
    mcstudio: 'MC Studio folder',
    mcstudioMissing: 'MC Studio download folder not found',
    notDownloaded: 'Nothing downloaded yet',
    detectedBy: {
      registry: 'Read from the registry',
      drive: 'Found at a drive root',
      user: 'Added manually'
    },
    userDirs: 'Added folders',
    noUserDirs: 'No folders added',
    dirMissing: 'Folder not found'
  },
  source: { mcstudio: 'MC Studio', custom: 'Added folder' },
  problems: {
    missing: 'Missing',
    updating: 'Update unfinished',
    verifyFailed: 'Verification failed',
    noManifest: 'No manifest'
  },
  defaultTag: 'Default',
  latestTag: 'Latest',
  size: { pending: 'Calculating…' },
  list: {
    title: 'Installed versions ({n})',
    note: 'Launch the dev client directly from here; to load components, use Projects › Dev test.'
  },
  launchArgs: {
    label: 'Launch arguments',
    placeholder: 'Extra arguments, e.g. screenSizeWidth=1280 screenSizeHeight=720',
    save: 'Save',
    hint: 'These extra arguments are used on every launch, including dev tests.'
  },
  card: {
    noManifest: 'No file manifest; integrity cannot be determined',
    missing: '{count} files missing',
    noExe: 'Executable missing',
    updating:
      'MC Studio has not finished updating this version; finish it in MC Studio before using it'
  },
  notices: {
    official: {
      title: 'New version {version} available',
      desc: 'This version is not on this computer yet. Download it in MC Studio, then click "Rescan".'
    },
    updating: {
      title: 'The update of {version} is not finished',
      desc: 'Files in the version folder differ from the target manifest. Finish the update in MC Studio before using this version.'
    },
    downloading: {
      title: 'MC Studio is downloading {version}',
      desc: 'Click "Rescan" when the download finishes; the new version will appear in the list.'
    },
    newer: {
      title: 'New version {version} downloaded',
      desc: 'The default version was chosen manually and does not switch to new versions automatically.'
    }
  },
  verify: {
    running: 'Verifying {version}',
    progress: '{done} / {total}',
    passed: '{version} passed: all {total} files match',
    cancelled: 'Verification of {version} was cancelled',
    failed: '{version} failed verification',
    mismatched: 'Content differs: {count}',
    missing: 'Missing: {count}',
    truncated: 'Up to 50 files are listed per category'
  },
  empty: {
    title: 'No dev packs found',
    desc: 'Dev packs are downloaded by MC Studio. After downloading, click "Rescan", or add the folder that contains your dev packs.'
  },
  unsupported: {
    title: 'Not supported on this system',
    desc: 'Dev packs are Windows programs and can only be detected and used on Windows.'
  },
  messages: {
    defaultSet: '{version} is now the default',
    defaultReset: 'Switched back to automatic choice',
    dirRemoved: 'Removed from the list; files in the folder are untouched',
    argsSaved: 'Launch arguments saved',
    launched: 'Dev pack {version} started',
    studioOpened: 'MC Studio opened'
  }
}
