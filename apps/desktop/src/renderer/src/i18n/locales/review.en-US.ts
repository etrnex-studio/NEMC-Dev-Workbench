/** 项目详情的“审查”页签，并入 review：机器翻译，未经人工复审，不确定准确性。 */
export default {
  run: {
    title: 'Simulated review',
    help: 'Checks the package that a push would upload, locally, following the inferred machine review flow: it packages the project the same way as a push, then checks it stage by stage.\nThe results are only what the local check found and do not mean the package will pass the machine review. Each item cites its source (an error code in the official docs or the Python module whitelist).',
    content: 'Packaged content',
    world: 'World “{name}”',
    worldUnnamed: 'World',
    behavior: 'Behavior packs {n}',
    resource: 'Resource packs {n}',
    sameAsPush: 'same as push',
    python: 'Python environment',
    pythonChecking: 'Reading…',
    pythonUnknown: 'Could not read it; the review checks the actual environment',
    noPython:
      'No usable Python 2.7: the review skips the syntax, name, import, forbidden call and pylint checks',
    noModules:
      '{names} not available: the review only checks syntax, names, imports and forbidden calls, and skips pylint',
    pythonOutdated: '{versions} · align to {target}',
    toSettings: 'Go to Settings › Dev toolkits',
    toSettingsAlign: 'Align in Settings',
    last: 'Last review',
    never: 'Not reviewed yet',
    start: 'Start review',
    cancel: 'Cancel',
    blocked: {
      broken: 'The project folder is not available',
      noType: 'The project type is unknown, so it cannot be packaged like a push',
      noWorld: 'There is no world yet; create one before reviewing',
      noPacks: 'The project has no packs'
    }
  },
  stages: {
    package: 'Packaging and extracting',
    archive: 'Archive and file names',
    packs: 'Pack type recognition',
    structure: 'Folder structure',
    manifest: 'manifest',
    json: 'JSON',
    content: 'Resource content',
    python: 'Python scripts'
  },
  severity: { error: 'Error', warning: 'Warning' },
  counts: { error: 'Errors {n}', warning: 'Warnings {n}' },
  result: {
    title: 'Review results',
    help: 'What the local check found, listed by stage in the inferred machine review order.\nError: reported by the machine review in actual tests.\nWarning: not allowed by the docs or the platform; whether the machine review blocks it has not been tested.\nThe machine review returns only one error code at a time, so the first stage with errors is marked.',
    pending: 'No review results yet. After you start a review, they are listed here by stage.',
    recognized: 'Recognized as',
    recognizedWorld: 'World',
    recognizedNone: 'No packs or world recognized',
    archive: 'Archive',
    archiveValue: '{files} files · {size} · took {seconds} s',
    scripts: 'Script checks',
    versionMismatch:
      'Environment differs from calibrated target ({expected}); some findings may vary.',
    show: 'Show',
    all: 'All {n}',
    firstFailing: 'The platform may stop here',
    none: 'No problems found',
    skipped: 'Skipped',
    showAll: 'Show all {n}',
    code: 'Error code {code}',
    whitelist: 'Whitelist',
    openFile: 'Open this line in VS Code',
    gap: 'Inconsistent criteria',
    suggest: 'Suggestion: {text}',
    gapUnknown:
      'The machine review environment differs here from the game runtime and the whitelist',
    copy: 'Copy report',
    copied: 'Report copied',
    empty: 'The local check found no problems',
    emptyHint: 'This does not mean the package will pass the machine review'
  },
  python: {
    ran: 'Python {python} · pylint {pylint} · mc-netease-sdk {sdk} · {files} .py files',
    partial:
      '{reason}: only syntax, names, imports and forbidden calls were checked ({files} .py files)',
    skipped: '{reason}: script checks were skipped',
    reasons: {
      no_python: 'No usable Python 2.7',
      no_pylint: 'No pylint',
      no_sdk: 'No mc-netease-sdk',
      no_scripts: 'No .py files in the package',
      lint_failed: 'pylint failed (see the log)',
      timeout: 'Script checks took longer than 10 minutes',
      failed: 'The launcher did not finish (see the log)',
      unknown: 'Unknown reason'
    }
  },
  report: {
    title: 'Simulated review · {name} · {time}',
    note: 'Results of a local check; they do not mean the package will pass the machine review'
  }
}
