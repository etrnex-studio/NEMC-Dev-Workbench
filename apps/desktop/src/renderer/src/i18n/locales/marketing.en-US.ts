/** 平台功能页的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from './zh-CN'
import promotion from './marketing-promotion.en-US'

const marketing: MessageSchema['marketing'] = {
  meta: 'Miscellaneous platform features from the web console',
  demoNotice:
    'This is a demo account: data comes from the built-in demo platform and never reaches the developer platform; write actions only change demo data. The demo verification code for batch gifting is 123456.',
  tabs: {
    discount: 'Discount Sales',
    moduleActivity: 'Work Campaigns',
    pcPromotion: 'PC Promotion Slots',
    pePromotion: 'Mobile Promotion Slots',
    flashSale: 'Weekend Flash Sale',
    batchGift: 'Batch Gifting'
  },
  signedOut: {
    title: 'Not signed in',
    desc: 'Platform features need a developer platform account. You can also try them with demo data.',
    action: 'Add account'
  },
  common: {
    confirm: 'OK',
    continue: 'Submit anyway',
    submit: 'Submit',
    search: 'Search',
    rules: 'Rules',
    total: '{n} in total'
  },
  weekdays: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  discount: {
    none: 'Coming soon',
    noneDesc: 'There is no discount sale in progress.',
    title: '{name} limited-time sale',
    types: {
      discount: 'Discount feature',
      sale: 'Special sale',
      rebate: 'Spend-and-save sale',
      unknown: 'Discount campaign'
    },
    period: 'Campaign: {from} to {to}',
    deadline: 'Signup deadline: {at}',
    expired: '(Closed)',
    partitions: 'Discovery sections',
    groupTitle: 'Signup',
    standardsTitle: 'Requirements',
    std: {
      types: 'Eligible mod types: {types}',
      range: 'Set the discount between {min}% and {max}% to take part',
      minPrice: 'The minimum price after discount is {price} diamonds',
      firstOnline: 'First published between {from} and {to}',
      rebate: 'Spend {threshold}, save {amount} after joining',
      priceLock:
        'For {days} days after the campaign, the discounted price cannot go below the campaign price'
    },
    candidates: 'Eligible resources',
    reviewing: 'Signed up (pending review)',
    accepted: 'Participating',
    joinSelected: 'Sign up selected',
    joinOne: 'Sign up',
    adTag: 'Ad plan',
    limit: 'Each group allows at most {limit} resources, including participating ones',
    adPlanTitle: 'Leaving the ad plan',
    adPlan:
      'Some selected resources are in an ad plan and will leave it automatically after signing up. Continue?',
    cancel: 'Withdraw',
    cancelConfirm: 'Withdraw the signup of “{name}”?',
    cancelled: 'Signup withdrawn',
    defaultPartition: 'Default section',
    columns: {
      name: 'Name',
      price: 'Price (diamonds)',
      after: 'Discounted (diamonds)',
      partition: 'Section',
      status: 'Status'
    },
    status: {
      reviewing: 'Pending review',
      accept: 'Approved',
      reject: 'Rejected',
      init: 'Rejected',
      unknown: 'Unknown'
    },
    joinTitleOf: '{type} sign-up',
    multiLead: 'You are setting the {n} selected resources to',
    itemName: 'Resource name',
    itemId: 'Resource ID',
    discount: 'Discount (%)',
    afterPrice: 'Price after discount: {price} diamonds.',
    minPriceWarn: 'The minimum price after discount is {price} diamonds',
    partition: 'Join a discovery section',
    no: 'No',
    yes: 'Yes',
    pickPartition: 'Choose a section',
    intro: 'Application notes',
    confirmJoin: 'Sign up',
    joined: 'Signup submitted for review'
  },
  moduleActivity: {
    prev: 'Previous',
    next: 'Next',
    period: '{from} to {to}',
    none: 'Coming soon',
    new: 'New',
    external: 'External page',
    ended: 'Ended',
    join: 'Take part',
    back: 'Back to list',
    signClosed: 'Signup closed',
    rules: 'Rules',
    announcement: 'Results',
    candidates: 'Eligible resources',
    reviewing: 'Under review',
    signEnded: 'Signup has closed',
    add: 'Add',
    adPlanBlocked: 'In an ad plan, cannot join',
    diamonds: '{price} diamonds',
    emeralds: '{price} emeralds',
    joinTitle: 'Submit application',
    joinNotice:
      'You are entering “{name}” in this campaign. Confirming means you agree to take part.',
    intro: 'Introduction',
    introPlaceholder: 'Type here',
    images: 'Promotional images',
    imageRule: 'png, jpg or jpeg, up to 10MB each',
    video: 'Promotional video',
    videoRule:
      'mp4 (H.264), 16:9, up to 90 seconds and 50MB; codec, ratio and length are checked by the platform',
    uploadTip:
      'You can upload an introduction, promotional images and a video for the work. Follow the campaign requirements.',
    later: 'Not now',
    submitted: 'Application submitted for review'
  },
  promotion,
  flashSale: {
    title: 'Weekend Flash Sale application',
    history: 'My applications',
    homeLabel: 'Back to open month',
    apply: 'Apply',
    applyTitle: 'Weekend Flash Sale application',
    date: 'Date',
    datePlaceholder: 'Choose a sale date',
    itemId: 'Mod ID',
    itemIdPlaceholder: 'Search mod name or enter a mod ID',
    item: 'Mod details',
    itemName: 'Mod',
    appliedAt: 'Applied',
    originalPrice: 'Original price {price}',
    noItem: 'No mod ID entered yet',
    ineligible: {
      notListed: 'The work is not listed, so it cannot enter',
      notDiamond: 'Only works priced in diamonds can enter',
      priceTooLow: 'The original price is below 100 diamonds, so it cannot enter'
    },
    salePrice: 'Sale price',
    diamonds: '{price} diamonds',
    quantity: 'Quantity',
    confirmTitle: 'Confirm entry',
    confirm:
      '“{name}” will enter the weekend flash sale on {date} with {quantity} copies. Once approved, the work is sold for {price} diamonds in limited quantity on that day. The entry cannot be withdrawn. Submit?',
    applied: 'Entry submitted for review',
    result: 'Result',
    status: {
      reviewing: 'Under review',
      approved: 'Approved',
      rejected: 'Rejected',
      cancelled: 'Cancelled',
      offShelf: 'Unlisted',
      onShelf: 'Listed',
      unknown: 'Unknown'
    }
  },
  batchGift: {
    template: 'Download template',
    upload: 'Upload order',
    allStatus: 'All statuses',
    createdTitle: 'Order created',
    created:
      '{total} records, {dedup} duplicates removed, estimated {amount} diamonds. The order awaits payment; nothing has been charged.',
    saved: 'File saved',
    detail: 'View details',
    export: 'Download report',
    pay: 'Pay',
    remove: 'Delete',
    removeConfirm: 'Delete order {id}? This cannot be undone.',
    removed: 'Order deleted',
    payTitle: 'Confirm payment',
    payConfirm:
      'Order {id} has {count} records and will charge about {amount} diamonds. Delivery starts right after payment and cannot be undone. A verification code will be sent to the email of the linked player account.',
    sendCode: 'Send code',
    codeTitle: 'Enter verification code',
    codeSentTo: 'The code has been sent to the email of the linked player account.',
    demoCode: 'The demo verification code is 123456.',
    codePlaceholder: '6-digit code',
    resend: 'Resend',
    resendIn: 'Resend in {seconds}s',
    codeSent: 'Code sent',
    paid: 'Paid. Delivery in progress.',
    detailTitle: 'Order details {id}',
    result: '{success} succeeded, {fail} failed',
    unknownCount: ', {count} unknown',
    columns: {
      id: 'Order ID',
      total: 'Records',
      estimated: 'Estimated (diamonds)',
      actual: 'Charged (diamonds)',
      result: 'Result',
      status: 'Status',
      created: 'Created'
    },
    status: {
      created: 'Awaiting payment',
      paying: 'Paying',
      delivering: 'Delivering',
      completed: 'Completed',
      closed: 'Closed',
      unknown: 'Unknown'
    },
    line: {
      uid: 'Player UID',
      itemId: 'Work ID',
      itemName: 'Work',
      price: 'Price (diamonds)',
      discount: 'Discount',
      finalPrice: 'Final price (diamonds)',
      status: 'Status',
      failReason: 'Failure reason'
    },
    lineStatus: {
      pending: 'Pending',
      success: 'Succeeded',
      alreadyOwned: 'Already owned (skipped)',
      uidNotFound: 'UID not found',
      failed: 'Failed',
      timeout: 'Result unknown',
      unknown: 'Unknown'
    }
  }
}

export default marketing
