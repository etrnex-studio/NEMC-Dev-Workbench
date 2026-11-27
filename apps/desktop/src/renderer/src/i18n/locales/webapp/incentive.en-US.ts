/** 活跃激励专区、作品推广券与折扣券活动的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const incentive: MessageSchema['incentive'] = {
  meta: 'Incentive activities, incentive fund history and promotion coupons',
  demoNotice:
    'Demo account: all data is fictional; write actions only change the demo data of this session.',
  total: '{n} in total',
  failed: 'Failed to load. Please try again later.',
  retry: 'Reload',
  signedOut: {
    title: 'Not signed in to the developer platform',
    desc: 'Sign in to join incentive activities, view the incentive history and use promotion coupons.',
    action: 'Add account'
  },
  tabs: {
    center: 'Activity center',
    history: 'Incentive history',
    coupons: 'Promotion coupons',
    rights: 'Benefits'
  },
  rights: {
    title: 'Benefits',
    desc: 'The developer platform does not provide any content in the benefits center yet.'
  },
  agreement: {
    title: 'Developer Incentive Program Service Agreement',
    loading: 'Loading the agreement…',
    loadFailed: 'Network error. Please try again later.',
    agree: 'Agree',
    disagree: 'Disagree'
  },
  fund: {
    title: 'Incentive fund this month',
    history: 'View history'
  },
  center: {
    noBanner: 'No activities yet. Stay tuned.',
    activities: 'Incentive activities',
    joined: 'Joined',
    join: 'Join',
    empty: 'No data',
    period: '{from} ~ {to}'
  },
  tags: {
    '1': 'Upcoming',
    '2': 'Latest',
    '3': 'Joined by me',
    '4': 'Settling',
    '5': 'Announcing',
    '6': 'Settled',
    '7': 'Past'
  },
  detail: {
    back: 'Back',
    info: 'Activity information',
    time: 'Activity period',
    signUpTime: 'Sign-up period',
    reward: 'Rewards',
    condition: 'Requirements',
    current: 'Current status',
    range: '{from} to {to}',
    introduce: 'Introduction',
    introduceEx: 'Notes',
    notice: 'Announcement',
    submit: 'Mod submission',
    submitTips: 'Submission requirements',
    notFound: 'The activity does not exist or has been removed.',
    none: '-'
  },
  status: {
    ended: 'Ended',
    signUpOpen: 'Sign-up open',
    publicity: 'Announcing',
    autoJoined: 'Joined automatically',
    joined: 'Joined'
  },
  signUp: {
    joined: 'Signed up',
    open: 'Sign up',
    notStarted: 'Sign-up not started',
    ended: 'Sign-up ended',
    ineligible: 'Requirements not met',
    notStartedTip: 'Sign-up has not started yet. It opens at {at}.',
    endedTip: 'Sign-up has ended. Please look out for other activities.',
    ineligibleTip:
      'You do not meet the sign-up requirements. Please look out for other activities.',
    success: 'Signed up'
  },
  submit: {
    limit: 'Mod limit',
    expand: 'Expand',
    collapse: 'Collapse',
    valid: 'Eligible mods',
    price: 'Price',
    add: 'Submit',
    addBatch: 'Submit selected',
    reviewing: 'Submitted mods',
    remove: 'Withdraw',
    removeBatch: 'Withdraw selected',
    accepted: 'Participating mods',
    idPlaceholder: 'Mod ID',
    namePlaceholder: 'Mod name',
    search: 'Search',
    reset: 'Reset',
    duplicate: '{name} has already been submitted. Do not submit it again.',
    selectFirst: 'Select mods first',
    added: 'Mods submitted',
    removed: 'Submission withdrawn',
    removeTitle: 'Withdraw submission',
    removeContent:
      'Withdraw {n} mod(s) from this activity? You can submit them again during the sign-up period.',
    confirm: 'Confirm',
    empty: 'No data'
  },
  history: {
    month: 'Month',
    source: 'Source',
    amount: 'Change',
    status: 'Settlement status',
    fromSettlement: 'Click to view the incentive history',
    statuses: { '0': 'Pending', '1': 'Settling', '2': 'Settled', '3': 'Settlement error' }
  },
  coupons: {
    emptyTitle: 'You do not have any promotion coupons yet',
    mine: 'My coupons ({n})',
    records: 'Usage ({n} running)',
    use: 'Use now',
    none: 'No promotion coupons',
    expireAt: 'Valid until {date}',
    expiring: 'Expires soon: {date}',
    recordsNote: 'Only usage records from the last 60 days are shown',
    types: { month: 'Monthly contribution reward' },
    columns: {
      task: 'Promotion',
      item: 'Promoted work',
      period: 'Period',
      status: 'Status',
      actions: 'Actions'
    },
    usage: {
      waiting: 'Waiting',
      exposing: 'Running',
      pending: 'Finished, report pending',
      done: 'Finished'
    },
    detail: 'Details'
  },
  useCoupon: {
    title: 'Use promotion coupons',
    period: 'Period',
    periodPlaceholder: 'Start date (Saturday)',
    periodRange: 'Promotes from {from} to {to}, 7 days',
    item: 'Work',
    itemPlaceholder: 'Search by work name',
    rejectReason: '{name} ({reason})',
    coupons: 'Coupons',
    type: 'Type',
    expire: 'Valid until',
    submit: 'Submit',
    cancel: 'Cancel',
    needStart: 'Select a start date',
    needItem: 'Select an eligible work',
    needCoupons: 'Select at least one coupon',
    confirmTitle: 'Use promotion coupons',
    confirmContent:
      'Use {n} coupon(s) to add recommendation exposure for "{item}" from {from} to {to}. The coupons are consumed on submission and this cannot be undone.',
    success: 'Submitted'
  },
  effect: {
    title: 'Promotion coupon results',
    id: 'Promotion ID',
    period: 'Period',
    item: 'Work',
    coupons: 'Coupons',
    exposureTitle: 'Promotion coupons give your work priority exposure',
    exposureLead: 'With the promotion coupon:',
    shownUp: 'Impressions rose to {n}x of the normal recommendation channel',
    diamondAmountUp: 'Revenue rose to {n}x of the normal recommendation channel',
    qualityTitle: 'Promotion coupons add quality exposure',
    quality: 'The conversion quality of the added exposure is "{q}" the normal channel',
    clickUp: 'Click-through rate is {n}x of the normal recommendation slot',
    buyUp: 'Purchase rate is {n}x of the normal recommendation slot',
    diamondUp: 'Diamond revenue per impression is {n}x of the normal recommendation slot',
    close: 'Close'
  },
  couponActivity: {
    tab: 'Discount coupons',
    none: 'No activities yet. Stay tuned.',
    period: 'Discount period',
    range: 'Discount range ({min}-{max})',
    effect: 'Applies to',
    currency: 'Currency',
    diamond: 'Diamonds',
    items: 'Mods',
    allItems: 'All diamond mods of this account',
    effects: { all: 'All players', vip: 'Members', fans: 'Fans' },
    columns: { name: 'Mod name', id: 'Mod ID', type: 'Type', subType: 'Subtype' },
    agree: 'I want to join this activity (cannot be withdrawn after submission)',
    submit: 'Submit',
    applied: {
      reviewing: 'Submitted',
      reject: 'Not accepted',
      upcoming: 'Starting soon',
      active: 'In effect'
    },
    confirmTitle: 'Join the discount coupon activity',
    confirmContent:
      'After joining "{name}", the mods will be sold to {target} at discount {discount} from {from} to {to}. This cannot be withdrawn after submission.',
    confirm: 'Submit',
    cancel: 'Cancel',
    success: 'Submitted'
  }
}

export default incentive
