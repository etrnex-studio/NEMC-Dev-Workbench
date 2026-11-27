/** 上架管理列表的弹窗文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const dialogs: MessageSchema['listing']['dialogs'] = {
  conflict: {
    label: 'Conflict detection',
    none: 'Do not receive',
    own: 'Only conflicts with my own mods',
    all: 'Conflicts across the platform',
    scope: 'Detection scope',
    scopes: [
      'All',
      'Animation files',
      'Texture mapping table',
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
      'Custom micro blocks',
      'Custom recipes',
      'Custom spawn rules',
      'Custom structures',
      'Custom tabs',
      'Custom trades',
      'Custom Chinese translations',
      'Custom large feature rules'
    ]
  },
  memory: {
    head: 'Peak memory of this mod is {size}M, above the recommended range',
    lines: [
      'It may cause lag or crashes for players',
      'If testing finds serious performance problems',
      'the platform will act under the mod performance violation rules'
    ],
    ref: 'Reference: ',
    link: 'Mod performance violation rules'
  },
  feedback: {
    title: 'Review feedback',
    close: 'OK',
    pricing: 'Pricing rules',
    pack: 'Packaging guide',
    suggest: 'Suggestions'
  },
  offlineTitle: 'Delist feedback',
  price: {
    title: 'Adjust price',
    name: 'Resource name',
    id: 'Resource ID',
    original: 'Original price',
    officialOriginal: 'Official original price',
    channelOriginal: 'Channel original price',
    priceType: 'Price type',
    current: 'Current price',
    officialCurrent: 'Official current price',
    channelCurrent: 'Channel current price',
    rank: 'Price tier',
    officialRank: 'Official price tier',
    channelRank: 'Channel price tier',
    select: 'Select',
    newPrice: 'New price',
    rankOption: 'Tier {n} direct price: {price} diamonds',
    diamond: 'Diamonds',
    point: 'Emeralds',
    submit: 'Submit',
    confirm: 'Change the price to {price} and submit a quick price change?',
    confirmChannel:
      'Change the official price to {price} and the channel price to {channel}, and submit a quick price change?',
    done: 'Price changed',
    officialPrice: 'Enter the official price',
    officialRankRequired: 'Select the official price tier',
    channelPrice: 'Enter the channel price',
    channelRankRequired: 'Select the channel price tier',
    channelLow: 'The channel price cannot be lower than the official price',
    legacyDiamond: [
      'Quick price changes allow ±50% of the original price and skip review',
      'The price cannot go below 50 diamonds and can be changed again after 24 hours'
    ],
    legacyPoint: [
      'Quick price changes allow 10 to 5000 emeralds and skip review',
      'It can be changed again after 24 hours'
    ],
    amount: { diamond: '{n} diamonds', point: '{n} emeralds' }
  },
  deposit: {
    title: 'Pay deposit',
    intro: 'A deposit is required first',
    amountLabel: 'Amount:',
    amount: '￥ {n}',
    pay: 'Go to pay',
    demoPaid: 'Demo order {billId} is treated as paid. Going online again.',
    real: 'Order {billId} created. The workbench does not handle payment; pay on the developer platform website, then go online again.'
  },
  perfExempt: {
    title: 'Notice',
    lead: 'Describe the performance exemption',
    placeholder: 'Describe the performance exemption',
    required: 'The description cannot be empty',
    confirm: 'Request a one-time performance review exemption for "{name}"?',
    submit: 'Submit',
    done: 'Submitted'
  },
  perfService: {
    title: 'Notice',
    status1:
      'Requests left this month: {remain}/{monthly}. Describe the problem below in as much detail as possible.',
    status2:
      'Your request was submitted and is in the queue. Cancel it if the problem is solved. Requests left this month: {remain}/{monthly}.',
    status4:
      'The optimization plan was sent by email. If you have questions, submit another description below.',
    placeholder: 'Describe the problem',
    attachments: 'Attachments:',
    limits: 'Formats: png, jpg, jpeg　Size: up to 10M',
    submit: 'Submit',
    cancelQueue: 'Cancel queue',
    question: 'Follow up',
    required: 'The problem description cannot be empty',
    tooMany: 'Up to 5 image attachments',
    submitting: 'Submitting...',
    done: 'Submitted'
  },
  lobby: {
    title: 'Operations config',
    selfTest: 'Mobile test tool self-test environment:',
    obt: 'Production environment:',
    note: 'Config notes:',
    notePlaceholder: 'Notes for reviewers',
    noteRequired: 'Content cannot be empty',
    format: 'Validate and format JSON',
    submit: 'Submit config',
    invalidJson: 'Invalid JSON',
    done: 'Submitted'
  },
  storage: {
    title: 'Storage data sort config',
    selfTest: 'Mobile test tool self-test keys',
    obt: 'Production keys',
    add: '+ Add key',
    exists: 'The key already exists',
    added: 'Added',
    removed: 'Removed'
  },
  playPlan: {
    title: 'Batch join the Mod Play Plan',
    available: 'Available mods',
    selected: 'Selected mods',
    keyword: 'Name/ID',
    search: 'Search',
    add: 'Add',
    remove: 'Remove',
    months: 'Select a term',
    join: 'Batch join',
    reset: 'Reset',
    agreeBefore: 'By clicking batch join, you agree for all mods above to the',
    agreement: ' Mod Play Plan Cooperation Agreement',
    agreementTitle: 'Mod Play Plan Cooperation Agreement',
    updatedAt: '* Last changed: {time}',
    needItems: 'Select mods',
    needMonths: 'Select a term',
    confirm:
      'Add {n} mods to the Mod Play Plan ({months})? They cannot leave the plan during the term.',
    done: 'Joined',
    monthOptions: { m6: 'Six months', m12: 'One year', m36: 'Three years', m0: 'Permanent' }
  },
  maintain: {
    title: 'Announcement',
    intro:
      'The following works may have stability issues because they have not been maintained for a long time or received player reports. Please maintain them soon:',
    item: 'Work: [{id}][{name}] last maintained [{time}]',
    outro: 'You can find these mods in your platform messages',
    ok: 'OK'
  }
}

export default dialogs
