/** 本地项目的界面文本：机器翻译，未经人工复审，不确定准确性。 */
export default {
  types: {
    addon: 'Add-on',
    map: 'Map',
    lobby: 'Online lobby',
    texture: 'Texture pack',
    unknown: 'Unknown type'
  },
  location: { library: 'Library', external: 'In place' },
  health: {
    ok: 'OK',
    missing_dir: 'Folder not found',
    missing_marker: 'Marker missing',
    mismatch: 'Replaced'
  },
  healthHint: {
    ok: 'The project folder is fine.',
    missing_dir: 'The folder was moved or deleted, or its drive is not connected.',
    missing_marker: 'The folder exists, but its .mcwb/workbench.json is missing or unreadable.',
    mismatch: 'The .mcwb/workbench.json in this folder belongs to another project.'
  },
  packKinds: { behavior: 'Behavior pack', resource: 'Resource pack' },
  actions: {
    refresh: 'Refresh',
    openLibrary: 'Open library',
    create: 'New or import',
    relocate: 'Locate…',
    repair: 'Rewrite marker',
    adopt: 'Adopt the project in this folder',
    remove: 'Remove project',
    openFolder: 'Open folder',
    delete: 'Delete project',
    exportAs: 'Export as {ext}',
    back: 'Back to projects',
    retry: 'Retry',
    copyPath: 'Copy path',
    more: 'More actions',
    openProject: 'Open project',
    test: 'Dev test',
    openEditor: 'Open in VS Code',
    openStudioEditor: 'Launch editor',
    editorMissing: 'VS Code not found'
  },
  toast: {
    created: 'Created project "{name}"',
    copied: 'Copied',
    removed: 'Removed from the workbench',
    relocated: 'Project location updated',
    repaired: 'Marker rewritten',
    deleted: 'Moved to the recycle bin',
    exported: 'Exported to {path}'
  },
  remove: {
    title: 'Remove from workbench',
    content:
      'Only the registration of "{name}" is removed; files are not touched. You can register it again later.'
  },
  studioEditorConfirm: {
    title: 'Launch experimental editor',
    content:
      'The built-in editor is an experimental feature and may be incomplete. Backing up your project files first is recommended. Continue?',
    confirm: 'Continue'
  },
  library: {
    title: 'Choose a library location',
    intro:
      'The library is the folder that holds your projects: new and imported projects go here by default, along with the workbench index and cache.',
    tipDisk: 'It can live on a drive with plenty of space.',
    tipInstall:
      'Do not put it inside the workbench install folder; it may be wiped on upgrade or uninstall.',
    tipExternal: 'Registered external folders stay where they are and are not affected.',
    suggested: 'Suggested location',
    useThis: 'Use this location',
    chooseOther: 'Choose another location…',
    label: 'Library'
  },
  list: {
    count: '{n} projects',
    createTitle: 'New or import',
    createDesc: 'Bedrock add-on · Folder · MC Studio · GitHub',
    emptyTitle: 'No projects yet',
    emptyDesc:
      'Create a Bedrock add-on, or register an existing folder or import works from MC Studio.',
    loadFailed: 'Could not read the project list',
    version: 'v{version}',
    noVersion: 'No version',
    packs: '{n} packs',
    noBranch: 'No branch',
    clean: 'No changes',
    changes: '{n} changes',
    noRepo: 'Not a repository',
    gitUnavailable: 'Git unavailable',
    bindings: '{n} linked components',
    unbound: 'No linked component',
    local: '{n} local',
    boundCount: '{n} linked to the platform',
    relationCount: '{n} relations',
    bindingsShort: '{n} linked',
    unboundShort: 'Not linked',
    nested: 'Parent repo',
    noMatch: 'No matching projects',
    noMatchDesc: 'Adjust the search or filters.'
  },
  create: {
    title: 'New or import project',
    subtitle:
      'A project is a mod folder on this computer. It is a Git repository by default and can be linked to platform components.',
    steps: { method: 'Method', config: 'Configure', confirm: 'Confirm' },
    planned: 'Planned',
    gitRequired: 'Requires Git; configure it in Settings › Version control',
    methods: {
      template: {
        title: 'New Bedrock add-on',
        desc: 'Create an add-on, map, online lobby or texture pack'
      },
      register: {
        title: 'Register a folder',
        desc: 'Files stay in place; only a .mcwb/workbench.json marker is written'
      },
      mcstudio: { title: 'Import from MC Studio', desc: 'Batch-import works from MC Studio' },
      clone: {
        title: 'Clone a Git repository',
        desc: 'Clone a remote repository into the library'
      },
      archive: {
        title: 'Import a file',
        desc: 'Supports .mcaddon / .mcworld / .zip and other archives'
      },
      platform: {
        title: 'Create from platform component',
        desc: 'Fetch the files of a listed component and link it'
      }
    },
    typeChoice: {
      label: 'Project type',
      world:
        'Maps and online lobbies have the same file layout and cannot be told apart. Choose the category you will publish it as.',
      packs: 'Preselected from the detected content; you can change it.'
    },
    prev: 'Back',
    next: 'Next',
    submit: 'Create project',
    template: {
      name: 'Project name',
      namePlaceholder: 'e.g. My mod',
      description: 'Description',
      descriptionPlaceholder: 'Optional',
      type: 'Type',
      mapNote:
        'The project root is the world folder; packs go into behavior_packs/ and resource_packs/',
      namespace: 'Namespace',
      namespaceHelp: 'Prefix for identifiers in the template; generated from the name by default',
      namespaceInvalid:
        'Start with a lowercase letter; lowercase letters, digits and underscores only, 2 to 32 characters',
      packs: 'Includes',
      behavior: 'Behavior pack',
      resource: 'Resource pack',
      packsRequired: 'Include at least one pack',
      packsTexture: 'Texture packs only include a resource pack',
      packsMap: 'Maps and online lobbies include both a behavior pack and a resource pack',
      git: 'Version control',
      initGit: 'Initialize a Git repository'
    },
    register: {
      intro:
        'Choose an existing project folder. Existing files are left untouched; only a .mcwb/workbench.json marker is written into the folder.',
      choose: 'Choose folder…',
      rechoose: 'Choose again…',
      path: 'Path',
      type: 'Detected type',
      packs: 'Packs',
      noPacks: 'No packs detected',
      world: 'Contains a world',
      alreadyProject: 'This folder is already a workbench project; its marker is kept.',
      alreadyRepo: 'This folder is already a Git repository; the repository is kept.',
      repoKept: 'Already in a Git repository; it is kept and not initialized again',
      nestedRepo:
        'This folder is inside the repository {root}; no nested repository will be created.',
      name: 'Project name',
      initGit: 'Initialize a Git repository'
    },
    clone: {
      url: 'Repository URL',
      urlInvalid: 'Enter a repository URL starting with https://',
      hint: 'After cloning into the library, packs are detected as for a folder.'
    },
    cloneProgress: {
      starting: 'Connecting to the remote…',
      counting: 'Counting objects',
      compressing: 'Compressing objects',
      receiving: 'Receiving objects',
      resolving: 'Resolving deltas',
      checkout: 'Checking out files',
      other: 'Cloning',
      hint: 'Large repositories can take a few minutes; cancelling removes what was downloaded.',
      cancel: 'Cancel clone'
    },
    archive: {
      intro:
        'Choose a .mcaddon, .mcpack, .mcworld, .mctemplate or .zip. It is unpacked into the library temp folder and checked before it is moved into the library.',
      choose: 'Choose archive…',
      rechoose: 'Choose another archive',
      unpacking: 'Unpacking and detecting…'
    },
    platform: {
      intro:
        'Pick a component of the current account. Its currently uploaded package is downloaded and the project is linked to it after import.',
      downloading: 'Downloading the component package…',
      failed: 'Could not download the package',
      fallback:
        'Download the source from the MC Studio cloud list or use your own backup, then import the local archive; the project is still linked to this component.',
      retry: 'Download again'
    },
    github: {
      fromGithub: 'From GitHub',
      fromUrl: 'Enter URL',
      repo: 'Repository',
      placeholder: 'Search accessible repositories',
      private: 'Private',
      signedOut: 'Sign in to GitHub to pick from your accessible repositories.',
      toSettings: 'Go to Settings › Version control'
    },
    confirm: {
      method: 'Method',
      name: 'Name',
      type: 'Type',
      namespace: 'Namespace',
      packs: 'Includes',
      location: 'Location',
      url: 'Repository URL',
      git: 'Git',
      inLibrary: 'Library (folder name generated from the project name)',
      gitInit: 'Initialize a local repository',
      gitKeep: 'Keep the existing repository',
      gitNone: 'Do not initialize',
      gitClone: 'Cloned repository',
      noteTemplate:
        'Files are only created in the library on this computer; the developer platform is not contacted.',
      noteRegister:
        'Existing files are left untouched; only the items listed above are written into this folder.',
      noteClone:
        'After cloning, the project is registered in the library; the developer platform is not contacted.',
      noteArchive:
        'Unpacked files are moved into the library; the developer platform is not contacted.',
      notePlatform:
        'The package was downloaded from the developer platform; the project is linked to the component, which is not changed.',
      file: 'Archive',
      component: 'Platform component',
      noteMap:
        'The world is generated in the project root; terrain is generated the first time the game enters it.',
      world: 'World',
      seed: 'seed {seed}',
      seedRandom: 'random seed',
      cheatsOn: 'cheats allowed',
      cheatsOff: 'no cheats'
    },
    tree: {
      dir: 'new-project/',
      repo: 'new Git repository',
      ignore: 'ignores build output and editor leftovers',
      marker: 'workbench marker and metadata',
      markerKept: 'exists, kept',
      remoteRepo: 'from the remote repository',
      repoFiles: 'files in the repository',
      packLists: 'pack lists',
      db: 'world data (empty)',
      worldData: 'world data',
      level: 'world settings'
    }
  },
  mcstudio: {
    title: 'Import from MC Studio',
    desc: 'Import MC Studio projects into the workbench. Source files are only read, never changed.',
    root: 'Download folder',
    detectedBy: {
      registry: 'Read from the registry',
      drive: 'Found on disk',
      user: 'Chosen manually'
    },
    choose: 'Choose another folder…',
    rescan: 'Rescan',
    notFoundTitle: 'MC Studio download folder not found',
    notFoundDesc:
      'MC Studio is Windows-only. If it is installed elsewhere, choose its download folder (the one containing a work folder).',
    chooseDir: 'Choose folder…',
    emptyTitle: 'No works in this folder',
    groups: {
      addon: 'Add-ons',
      map: 'Maps',
      lobby: 'Online lobbies',
      texture: 'Texture packs',
      unsupported: 'Not supported'
    },
    selectAll: 'Select all importable works',
    selected: '{n} selected',
    initGit: 'Initialize Git repositories',
    gitKept: 'All selected works already have Git repositories; they are kept on import',
    gitPartlyKept:
      '{n} selected works already have Git repositories and keep them; the switch applies to the rest',
    import: 'Import selected ({n})',
    updated: 'Modified {time}',
    warnings: {
      unsaved: 'Unsaved changes in the official editor',
      customDirMissing: 'Custom work folder does not exist'
    },
    hasGit: 'Git repository',
    hasGitHint: 'History and remotes are kept on import; no new repository is created.',
    states: { waiting: 'Waiting', copying: 'Copying', done: 'Imported', failed: 'Failed' },
    result: {
      imported: 'Imported {n} projects',
      failed: '{n} works failed to import',
      none: 'No projects were imported'
    }
  },
  detail: {
    title: 'Project details',
    notFound: 'Project not found',
    packs: { title: 'Packs', empty: 'No packs detected', minEngine: 'engine ≥ {v}' },
    tabs: {
      overview: 'Overview',
      info: 'Info',
      testing: 'Dev test',
      review: 'Review',
      platform: 'Platform'
    },
    bindingsSummary: '{n} platform components linked',
    toPlatform: 'View platform links',
    git: {
      title: 'Version control',
      unavailable:
        'Git is not available. Once set up, you can initialize the repository in one click.',
      notRepo: 'This project is not a Git repository yet.',
      toSettings: 'Open settings',
      init: 'Initialize repository',
      initDone: 'Repository initialized',
      branch: 'Branch',
      noBranch: 'No branch',
      changes: 'Changes',
      clean: 'No uncommitted changes',
      changesValue: '{n} uncommitted changes',
      sync: 'Sync',
      syncValue: '{ahead} ahead, {behind} behind',
      remote: 'Remote',
      noRemote: 'Not set',
      commits: 'Commits',
      noCommits: 'No commits yet',
      commit: 'Commit all changes',
      publish: 'Create GitHub repository and push',
      githubLogin: 'Sign in to GitHub to create a remote repository',
      push: 'Push',
      pushed: 'Pushed',
      nested:
        'The project is inside the repository {root}; commits only include changes in the project folder.',
      moreFiles: '{n} more changes'
    },
    commit: {
      title: 'Commit all changes',
      message: 'Commit message',
      placeholder: 'e.g. Add new items',
      submit: 'Commit',
      done: 'Committed'
    },
    publish: {
      title: 'Create GitHub repository and push',
      name: 'Repository name',
      nameInvalid: 'Letters, digits, hyphens, underscores and dots only',
      private: 'Private repository',
      submit: 'Create and push',
      done: 'Pushed to GitHub'
    },
    bindings: {
      title: 'Platform links',
      empty: 'No linked platform component',
      channels: { pe: 'Mobile' },
      others: 'Other account',
      bind: 'Link platform component',
      unbind: 'Unlink',
      unbindContent: 'Unlink component {id}? Only .mcwb/workbench.json in the project is changed.',
      bound: 'Linked',
      unbound: 'Unlinked'
    },
    picker: {
      title: 'Link platform component',
      search: 'Search by component name or ID',
      empty: 'No components found',
      bound: 'Linked',
      mismatch: 'Category mismatch',
      submit: 'Link'
    },
    delete: {
      title: 'Delete project',
      content: 'The project folder will be moved to the system recycle bin.',
      runningWarning:
        '{n} dev test(s) are currently running for this project. They will be stopped before moving the folder to the recycle bin.',
      prompt: 'Type the project name "{name}" to confirm',
      submit: 'Delete',
      stopAndSubmit: 'Stop tests and delete'
    }
  }
}
