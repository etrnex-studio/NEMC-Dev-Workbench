/** 项目的封面与背景、前置模组、平台页，并入 projects：机器翻译，未经人工复审，不确定准确性。 */
export default {
  appearance: {
    edit: 'Cover & background',
    cover: 'Change cover',
    background: 'Change background',
    fromFile: 'Choose a file…',
    coverPack: 'Use pack icon',
    coverPlatform: 'Download component icon',
    coverGradient: 'Preset gradients',
    reset: 'Reset to default',
    backgroundPlatform: 'Choose from component images',
    backgroundPlatformFirst: 'Use first carousel image',
    carouselSlot: 'Carousel {n}',
    bannerImage: 'Homepage banner',
    videoCover: 'Video cover',
    videoCoverIndexed: 'Video cover {n}',
    loadingPlatformImages: 'Loading component images…',
    noPlatformImages: 'No background images on this component',
    backgroundDefault: 'Use cover effect (default)',
    saved: 'Updated and saved in the project .mcwb folder'
  },
  prereq: {
    title: 'Prerequisites',
    add: 'Add',
    edit: 'Edit prerequisites',
    addPlaceholder: 'Choose a local project',
    empty: 'No prerequisites yet.',
    missing: 'Missing here',
    missingHint: 'Prerequisites not registered on this computer',
    fromManifest: 'From manifest',
    record: 'Record',
    openRepo: 'Open repository',
    remove: 'Remove prerequisite',
    removeConfirm:
      'Remove prerequisite "{name}"? Its packs are also removed from the dependencies in this project manifest.',
    added: 'Prerequisite added',
    removed: 'Prerequisite removed',
    note: 'Prerequisites are stored in .mcwb and synced with the repository; adding one also writes it to the manifest dependencies. Missing prerequisites are marked after pulling on another computer.'
  },
  platform: {
    create: 'New platform component',
    emptyHint: 'No linked components yet: link an existing one or create one from this project.',
    notMine: 'Not owned by the current account',
    statusUnknown: 'Status unavailable',
    statusBlocked: 'Currently "{status}", not available',
    categoryMismatch:
      'The component category ({component}) does not match the project type ({project})',
    otherCategory: 'Other category',
    queueTitle: 'Review queue',
    queueFallback: 'There are {n} components in the review queue. Continue?',
    continue: 'Continue',
    queueDeclined: 'Queue not confirmed; not submitted',
    batchLead: 'Each selected component is submitted separately.',
    done: 'Submitted',
    close: 'Done',
    runOn: 'Run on {n} components',
    update: {
      title: 'Update',
      push: 'Push to platform',
      pushSelfTest: 'Push and self-test',
      lead: 'The project is packaged and uploaded to each selected component: their edit pages open one after another; save each to continue.',
      go: 'Package and open editors ({n})',
      viaEditor: 'Confirm in the editor, one by one',
      direct: 'Push directly (no editor)',
      directTitle: '{action}: direct',
      directLead:
        'Without opening the editor: each component keeps its current platform details and only its package is replaced with the newly packaged project. Components with incomplete details are skipped.',
      goDirect: 'Push directly ({n})',
      onlineTag: 'Calls update API',
      onlineNotice:
        '{n} live component(s) selected: pushing will call the update API directly to write a new version.',
      onlineNoticeSelfTest:
        '{n} live component(s) selected: pushing will call the update API first, then submit for self-test.'
    },
    uuids: {
      setting: 'Use separate UUIDs per component',
      settingHint:
        'Recommended: the platform does not allow two mods with the same UUID. Later pushes to the same component reuse the same set.',
      hint: 'For components pushed for the first time, choose the UUID mode in the row; it is saved in .mcwb and reused later.',
      sourceShort: 'Keep source UUIDs',
      mappedShort: 'Generate new set',
      oneSource: 'Only one component can keep the source UUIDs; choose a new set for the others.',
      reset:
        'Pack UUIDs changed, so the push UUID settings were reset; choose them again on the next push.'
    },
    actions: {
      title: 'Actions',
      selfTest: 'Self-test with review',
      selfTestNoCheck: 'Self-test without review',
      applyReview: 'Submit all for review',
      hint: 'Only components whose status allows it can be selected.'
    }
  }
}
