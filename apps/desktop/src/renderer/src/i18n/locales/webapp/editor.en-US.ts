/** 手机版组件的新建与编辑的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'
import editorLobby from './editor-lobby.en-US'

const editor: MessageSchema['editor'] = {
  project: {
    pack: 'Package and upload project "{name}"',
    packed: 'Project packaged and uploaded; save when ready',
    bound: 'Linked to the project',
    useCover: 'Use project cover',
    queue: 'Pushing in order: {n} of {total}. The next one opens after saving.',
    skip: 'Skip this one',
    skipLast: 'Skip and return to project',
    onlinePush:
      'This component is live; saving calls the update API directly to write a new version.',
    onlinePushSelfTest:
      'This component is live; saving calls the update API directly to write a new version, then submits for self-test.'
  },
  direct: {
    title: 'Direct push',
    titleSelfTest: 'Direct push and self-test',
    meta: 'Project "{name}": without opening the editor, each component keeps its current platform details and only gets the newly packaged project as its package',
    back: 'Back to project',
    nothing: 'No components to push',
    running: 'Pushing…',
    summary: '{done} done, {failed} failed',
    steps: {
      waiting: 'Waiting',
      packing: 'Packaging',
      updating: 'Updating',
      saving: 'Saving',
      testing: 'Self-test',
      done: 'Done',
      failed: 'Failed'
    },
    incomplete: 'Incomplete ({section}): {detail}',
    discount:
      'This component is under discount-event review; saving removes it from the event. Confirm in the editor before saving.',
    queueDeclined: 'Review queue not confirmed; not saved',
    testDeclined: 'Saved; review queue not confirmed, so no self-test was submitted',
    testFailed: 'Saved; self-test not submitted: {reason}',
    openEditor: 'Fix in editor',
    leave:
      'The push is not finished. If you leave, the remaining components will not be pushed. Leave anyway?',
    stopped: 'Push stopped'
  },
  common: {
    confirm: 'OK',
    yes: 'Yes',
    no: 'No',
    uploaded: 'Uploaded'
  },
  page: {
    titleNew: 'Publish new resource',
    titleEdit: 'Edit resource',
    crumbNew: 'New',
    crumbEdit: 'Edit',
    itemId: 'Resource ID {id}',
    newMeta: 'A new component is "Pending submission" after saving',
    loadFailed: 'Unable to load the editor',
    retry: 'Retry',
    variantNew: 'New form',
    variantLegacy: 'Legacy form',
    variantHint:
      'Demo accounts can switch between both forms; real accounts follow can_sync_pc returned by the platform. Switching discards unsaved changes'
  },
  status: {
    online: 'Online',
    accept: 'Reviewed - approved',
    reject: 'Reviewed - rejected',
    reviewing: 'In review',
    init: 'Pending submission',
    appoint_online: 'Scheduled',
    self_test: 'Published to self-test',
    processing: 'Processing'
  },
  sections: {
    basic: 'Basic info',
    price: 'Pricing',
    detail: 'PE details',
    guide: 'Mod guides',
    guideCount: 'Mod guides ({count}/5)',
    summary: 'PE update notes',
    online: 'PE listing settings',
    resource: 'PE resource management',
    images: 'PE images',
    video: 'Video'
  },
  legacySections: {
    basic: 'Basic info',
    price: 'Pricing',
    resource: 'PE resource management',
    online: 'Listing settings',
    detail: 'Details',
    summary: 'Update notes',
    images: 'Images',
    video: 'Video'
  },
  actions: {
    back: 'Back',
    save: 'Save draft',
    submit: 'Submit for review',
    issues: '{count} items still need attention'
  },
  save: {
    incomplete: 'Please complete: {section}',
    legacy: {
      basic: 'Please complete the basic info',
      price: 'Please complete the pricing',
      online: 'Please complete the listing settings',
      resource: 'Please complete the mod info before submitting',
      detail: 'Please complete the details before submitting'
    },
    discountActivity: 'This resource is in a discount event. Save the changes?',
    noChange: 'Nothing has changed',
    saved: 'Saved, not yet submitted for review'
  },
  review: {
    repeat: 'Submit for review again?',
    needScope: 'Please choose a detection scope',
    done: 'Submitted for review',
    conflict: 'Conflict check',
    scope: 'Scope',
    notify: {
      n0: 'Do not receive',
      n1: 'Only conflicts with my own mods',
      n2: 'Conflicts across the platform'
    },
    scopes: [
      'All',
      'Animation files',
      'Terrain texture mapping',
      'Biome Client',
      'Block textures',
      'Skeletal animation',
      'Mesh',
      'Skeleton',
      'Camera config',
      'Effects',
      'Client entities',
      'Fonts',
      'Item resources',
      'Materials',
      'Particles',
      'Render controllers',
      'Audio files',
      'Languages',
      'Textures',
      'UI',
      'Achievement definitions',
      'Animation controllers',
      'Custom blocks',
      'Custom books',
      'Custom dimensions',
      'Custom effects',
      'Custom enchantments',
      'Custom entities',
      'Custom features',
      'Custom feature rules',
      'Custom groups',
      'Custom items',
      'Custom large features',
      'Custom loot tables',
      'Custom microblocks',
      'Custom recipes',
      'Custom spawn rules',
      'Custom structures',
      'Custom tabs',
      'Custom trades',
      'Custom Chinese translations',
      'Custom large feature rules'
    ]
  },
  rules: {
    name: 'Please enter a name',
    removeReason: 'Please give a reason for leaving the realm zone',
    collection: 'Please enter a collection name',
    original: 'Please choose whether this is an original work',
    proof: 'Please upload a screenshot proving authorization or cooperation',
    jointName: 'Please choose the official collaboration',
    jointTags: 'Please choose the collaboration type',
    priceType: 'Please choose a price type',
    priceRank: 'Please choose a price tier',
    channelPrice: 'The channel price cannot be lower than the official channel price',
    info: 'Please enter content',
    infoTooLong: 'Over the length limit, please shorten it',
    weakReason: 'Please enter the soft delisting reason',
    priType: 'Please choose a main category',
    subType: 'Please choose a subcategory',
    modSecond: 'Please choose a subcategory (new)',
    labelsMax: 'Choose at most 3 tags',
    labelsPlay: 'Choose at least one gameplay tag',
    labelsTheme: 'Choose at least one theme tag',
    effects: 'Please choose the main and sub effect categories',
    rarity: 'Please choose a rarity',
    playPlanMonths: 'Please choose the play plan duration',
    mountCall: 'Please choose whether to enable mount summoning',
    bodyType: 'Please choose a body type',
    lobbyTags: 'Choose at least one category',
    achievementConfig: 'Upload the achievement config package',
    achievementBackground: 'Upload the achievement page image',
    pack: 'Resource package not uploaded, please fix before submitting',
    packType: 'The upload format must be: {list}',
    images: 'Please upload all images in the required sizes, thanks!',
    needCover: 'A video requires a cover image',
    needVideo: 'A cover image requires a video'
  },
  basic: {
    name: 'Resource name',
    namePlaceholder: 'Enter the resource name',
    itemId: 'Resource ID',
    normalNumber: 'Mod code',
    vanityNumber: 'Vanity mod code',
    domain: 'Join the "My Realm" zone',
    domainConfirm:
      'I confirm the mod is adapted to the "My Realm" zone and want to add it to the zone',
    domainPrice: 'The "My Realm" zone does not support this price type yet.',
    domainType: 'The "My Realm" zone only supports map, texture/shader and add-on mods!',
    removeReason: 'Reason for leaving the "My Realm" zone',
    inCollection: 'Join a collection',
    collection: 'Collection',
    collectionPlaceholder: 'Enter the collection name',
    officialItem: 'First-party mod (cannot be added to cart)',
    officialItemNote:
      'When enabled, subcategory (new) and recommended tags are optional for add-ons',
    original: 'Original work',
    proof: 'Proof screenshot',
    proofRule: 'Formats: png, jpg, jpeg; max size: 10M',
    joint: 'Official collaboration content',
    jointName: 'Collaboration',
    jointTags: 'Collaboration type',
    tags: 'Mod tags',
    tagsPlaceholder: 'Search tags / enter custom tags',
    tagsTip:
      'Up to 5 tags, each up to 12 characters (a CJK character counts as 2). Pick from the tag library or enter your own.',
    tagsMax: 'No more than 5 tags',
    tagsLength: 'A tag cannot exceed 12 characters',
    prerequisite: 'Prerequisite mod',
    prerequisitePlaceholder: 'Search prerequisite mods',
    prerequisiteNote:
      'Search and choose an uploaded private prerequisite mod; only one can be linked',
    version: 'Resource version',
    activityDesc: 'Activity notes',
    activityPlaceholder:
      'Introduction and notes for joining official activities; not shown in the game',
    syncPc: 'Also generate a PC mod',
    syncPcNote:
      'Fill in the PC mod info (map, PC tags, PC details and images) on the developer platform website. The main category and subcategory have been cleared, please choose them again.'
  },
  price: {
    prerequisite: 'Prerequisite mods are always free; no pricing needed.',
    type: 'Price type',
    unrestricted: 'Custom diamonds',
    point: 'Emeralds',
    eaFree: 'Early access mods cannot be priced',
    noCard:
      'Accounts without bank card verification cannot price in diamonds; apply for verification in your profile on the developer platform website',
    realnamePending: 'Until real-name verification passes, new components can only be free',
    activityLocked:
      'The component passed discount activity review; the price type cannot be changed now',
    rank: 'Price tier',
    officialRank: 'Official price tier',
    channelRank: 'Channel price tier',
    rankPlaceholder: 'Choose a price tier',
    rankOption: 'Tier {order} direct price: {price} diamonds',
    price: 'Price',
    officialPrice: 'Official price',
    channelPrice: 'Channel price',
    channelLower: 'Cannot be lower than the official channel price',
    discount: 'Discounts',
    addDiscount: 'Add discount',
    discountNotAllowed: 'The chosen tier does not allow discounts',
    discountPercent: 'Discount (%)',
    vipDiscount: 'Member discount (%)',
    channelDiscount: 'Channel discount (%)',
    channelVipDiscount: 'Channel member discount (%)',
    discountPeriod: 'Period',
    discountRange: 'Please choose the period',
    discountValue: 'Please enter the discount',
    discountOverlap: 'Periods cannot overlap',
    discountChannelLower: 'Channel price and final price cannot be lower than the official channel',
    discountTag: '{from}-{to} discount: {discount}% final price {price} {unit}',
    unitDiamond: 'diamonds',
    unitPoint: 'emeralds'
  },
  rich: {
    previewTitle: 'Details preview',
    previewNote:
      'The mockup is drawn by the workbench, not a game screenshot; check the game for the actual look.'
  },
  detail: {
    placeholder: 'Enter content here'
  },
  guide: {
    create: 'New guide',
    hintRemote:
      'For saved components, creating, editing and deleting guides takes effect immediately and is not part of saving',
    hintLocal: 'Guides are saved together with the component',
    colStatus: 'Status',
    colTitle: 'Guide title',
    colActions: 'Actions',
    edit: 'Edit',
    remove: 'Delete',
    empty: 'Nothing uploaded yet',
    status: {
      init: 'Initialized',
      reviewing: 'In review',
      accept: 'Approved',
      online: 'Published',
      hide: 'Hidden'
    },
    dialogTitle: 'Upload mod guide',
    titlePlaceholder: 'Enter the guide title',
    contentPlaceholder: 'Enter the guide content',
    titleEmpty: 'The guide title cannot be empty',
    contentEmpty: 'The guide content cannot be empty',
    tooManyImages: 'A guide can have at most 5 images; it currently has {count}',
    busy: 'Request in progress, please wait',
    closeNew: 'The guide is not saved; closing will lose it. Continue?',
    closeEdited: 'Closing now discards all changed text. Continue?',
    removeConfirm: 'This takes effect immediately. Delete "{title}"?',
    saved: 'Guide saved',
    removed: 'Guide deleted'
  },
  summary: {
    placeholder: 'Briefly describe this update (no spaces or line breaks)'
  },
  online: {
    weakOffline: 'Soft delist',
    reason: 'Soft delisting reason',
    reasonPlaceholder: 'Enter the soft delisting reason'
  },
  resource: {
    priType: 'Main category',
    priPlaceholder: 'Choose a main category',
    prerequisiteType: 'Prerequisite mod',
    subType: 'Subcategory',
    subPlaceholder: 'Choose a subcategory',
    modSecond: 'Subcategory (new)',
    modSecondPlaceholder: 'Choose a subcategory (new)',
    priEffect: 'Main effect category',
    subEffect: 'Sub effect category',
    labels: 'Recommended tags',
    labelsPlaceholder: 'Choose recommended tags',
    playLabels: 'Gameplay tags',
    themeLabels: 'Theme tags',
    rarity: 'Rarity',
    playPlan: 'Join the mod play plan',
    planAgreeBefore: 'Choosing yes means you agree to the',
    planAgreement: 'Mod Play Plan Cooperation Agreement',
    planAgreementTitle: 'Mod Play Plan Cooperation Agreement',
    planMonths: 'Play plan duration',
    planJoined: 'Joined the play plan, leaves on {time}',
    months: {
      m6: 'Six months',
      m12: 'One year',
      m36: 'Three years',
      m0: 'Permanent'
    },
    ea: 'Early access mod',
    eaCooldown: 'Next early access mod available in {d}d {h}h {m}m',
    mountCall: 'Mount summoning',
    enable: 'On',
    disable: 'Off',
    modVersion: 'modAPI version',
    bodyType: 'Body type',
    pack: 'Resource package',
    packBelow: 'Width*height must be less than: {size}',
    packAbove: 'Width*height must be greater than: {size}',
    packFixed: 'Fixed size, width*height: {sizes}',
    packFormats: 'Formats: {list}',
    packSize: 'Max size: {size} MB; up to {drop} MB when dropped into the box',
    packEa: 'Early access mode needs no package; add a trial mod resource so players can play',
    addVersion: 'Bump version'
  },
  lobby: editorLobby,
  media: {
    iterationIcon: '{title} (not enabled yet)',
    banner: 'PE resource center home carousel banner'
  },
  video: {
    video: 'Video',
    cover: 'Cover',
    kept: 'Uploaded video',
    rules: {
      codec: 'Video codec: H264 mp4',
      audio: 'Audio codec: AAC',
      ratio: 'Aspect ratio: 16:9',
      size: 'Max size: 50M',
      duration: 'Max length: 1 min 30 s'
    },
    problems: {
      duration: 'The video cannot be longer than 1 min 30 s!',
      ratio: 'The video should be 16:9; current resolution is {width}:{height}',
      codec: 'Failed to read the video; only H264 MP4 is supported',
      read: 'Failed to read the video size; only H264 MP4 is supported and it should be 16:9'
    }
  }
}

export default editor
