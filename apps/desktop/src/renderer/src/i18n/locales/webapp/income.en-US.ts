/** 收益管理的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const income: MessageSchema['income'] = {
  meta: 'Mobile revenue and China settlement',
  demoNotice:
    'This is the demo account: revenue data is fictional; settlements, tracking numbers and appeals only change demo data.',
  signedOut: {
    title: 'Not signed in to the developer platform',
    desc: 'Sign in to view revenue and apply for settlement.',
    action: 'Sign in to the developer platform'
  },
  tabs: { view: 'Revenue', settle: 'Settlement' },
  kinds: { pe: 'Mods', lobby: 'Lobby goods', adv: 'Ads' },
  scope: { view: 'Mobile', settle: 'China' },
  common: {
    search: 'Search',
    reset: 'Reset',
    total: '{n} in total',
    back: 'Back',
    pending: 'Pending',
    none: 'None',
    yuan: '￥{n}',
    minusYuan: '-￥{n}',
    confirm: 'OK',
    submit: 'Submit',
    more: 'More actions',
    notice: 'Notice'
  },
  list: {
    itemId: 'Mod ID',
    itemName: 'Mod name',
    createdAt: 'Uploaded',
    keyword: 'ID / name',
    itemIdPlaceholder: 'Enter mod ID',
    itemNamePlaceholder: 'Enter mod name',
    keywordPlaceholder: 'Enter ID or name',
    viewIncome: 'View revenue'
  },
  adv: {
    itemId: 'Component ID',
    itemName: 'Mod',
    startedAt: 'Start time',
    month: 'Month',
    watchTimes: 'Monthly views',
    downloadTimes: 'Monthly ad downloads',
    cpmValue: 'Value per video play',
    income: 'Monthly settled revenue',
    uncalculated: 'Not calculated yet'
  },
  stats: {
    title: '{name} revenue',
    from: 'Start date',
    to: 'End date',
    shortcuts: {
      yesterday: 'Yesterday',
      week: 'Last week',
      month: 'Last month',
      quarter: 'Last 3 months',
      halfYear: 'Last 6 months'
    },
    refundLabel: 'Order status',
    refund: { all: 'All', refunding: 'Refunding', refunded: 'Refunded' },
    orderId: 'Order ID',
    playerId: 'Player ID',
    nickname: 'Player nickname',
    productName: 'Item',
    query: 'Search',
    export: 'Export results',
    exported: 'Saved to {path}',
    totalLabel: 'Total revenue',
    pickRange: 'Please choose a start date and an end date',
    overYear: 'The date range cannot exceed one year',
    emptyInitial: 'Choose a date range and search',
    emptyLoading: 'Searching...',
    emptyResult: 'No revenue between {from} and {to}',
    cards: {
      diamonds: 'Diamonds',
      points: 'Emeralds',
      orders: 'Orders',
      share: 'Revenue share',
      shareHint: 'Diamonds'
    },
    trend: 'Daily spending',
    columns: {
      orderId: 'Order ID',
      date: 'Date',
      playerId: 'Player ID',
      priceType: 'Price type',
      price: 'Price',
      discount: 'Discount',
      purchaseLimit: 'Purchase limit',
      shareRate: 'Share rate',
      amount: 'Amount',
      status: 'Order status',
      shareAmount: 'Share amount',
      product: 'Item',
      actions: 'Actions'
    },
    unlimited: 'Unlimited',
    view: 'View',
    priceTypes: {
      diamond: 'Diamonds',
      point: 'Emeralds',
      nosale: 'Not for sale',
      gift: 'Gift pack',
      free: 'Free'
    }
  },
  order: {
    title: 'Order details',
    orderId: 'Order ID',
    time: 'Order time',
    playerId: 'Player ID',
    amount: 'Amount',
    product: 'Item',
    events: 'Related events',
    event: 'Event',
    eventTime: 'Time',
    noRecord: 'No record',
    limit: 'Only data from the last 180 days can be queried'
  },
  settle: {
    columns: {
      month: 'Month',
      platform: 'Platform',
      appliedAt: 'Applied at',
      income: 'Monthly revenue',
      available: 'Settleable revenue',
      diamonds: 'Diamonds spent',
      incentive: 'Incentives',
      penalty: 'Penalties',
      playPlan: 'Play plan revenue',
      usage: 'Estimated server cost',
      tax: 'Tax',
      status: 'Progress',
      actions: 'Actions'
    },
    platforms: { pe: 'Mobile', pc: 'PC' },
    noApply: 'Not applied',
    whitelistOpen: 'Withdrawal open for a limited time',
    tips: {
      developerShare: 'Developer share: {n}',
      allowance: 'Allowance: {n}',
      tax: 'Tax: ￥{n}',
      rate: 'Exchange rate: {r}',
      cash: 'Cash revenue: ￥{n}',
      notEnough: 'Accumulated revenue is below {min} yuan and cannot be settled',
      monthLine: '{month}: ￥{n}',
      refund: 'Emergency refund deduction {id}: ￥{n}',
      penaltyTotal: 'Due: ￥{n}',
      penaltyPaid: 'Deducted: ￥{n}',
      penaltyDue: 'To be deducted: ￥{n}',
      penaltyDetail: 'Details:',
      penaltyLine: 'Performance penalty {id}: ￥{n}'
    },
    status: {
      init: 'Not settled',
      fail: 'Settlement failed',
      applying: 'Settling',
      pay_success: 'Paid',
      pay_fail: 'Payment failed',
      need_modify: 'Settlement info needs correction',
      other: '---'
    },
    actions: {
      start: 'Start settlement',
      retry: 'Settle again',
      reapply: 'Reapply',
      express: 'Submit tracking number',
      appeal: 'Appeal',
      detail: 'Details'
    },
    reapplyTitle: 'Notice',
    reapplyContent:
      'A new payment request will be made for this failed settlement. Please make sure the settlement information is correct. Reapply now?',
    reapplyOk: 'Reapply',
    stateChanged:
      'This settlement cannot be processed in its current state. Please refresh and try again.',
    infoReviewing: 'Settlement information is under review. Please wait.',
    infoNeedUpdate:
      'Settlement information is incorrect. Please correct it on the developer platform website first.',
    cards: {
      available: 'Settleable revenue',
      availableHint: '{month} · mobile and PC',
      income: 'Revenue of {n} months',
      incentive: 'Total incentives'
    },
    trend: 'Monthly revenue (yuan)',
    retry: 'Reload'
  },
  info: {
    title: 'Settlement information',
    diamonds: 'Diamonds spent this month: {n}',
    income: 'Revenue share this month: {n} yuan (including {m} yuan allowance)',
    tax: 'Tax: ￥{n}',
    taxIncome: 'After-tax revenue this month: ￥{n}',
    method: 'Invoice method: {m}',
    privateHint:
      'Supplier name, bank and card number are not shown in the workbench. To view or change settlement information, use the developer platform website.',
    invoiceLabel: 'Upload e-invoice',
    invoiceFormat: 'Formats: png, jpg, jpeg, pdf',
    invoiceSize: 'Size limit: 8M',
    invoiceRequired: 'Please upload the e-invoice',
    submit: 'Submit',
    confirmTitle: 'Submit settlement request',
    confirmContent:
      'A settlement (payment) request for {month} {platform} will be sent to the platform. The amount is calculated by the platform and the request cannot be withdrawn. Continue?',
    submitted: 'Settlement request submitted. Please wait.'
  },
  methods: {
    individual_withhold: 'Individual, tax withheld',
    individual_owned: 'Individual, own tax invoice',
    company_owned: 'Company, own tax invoice'
  },
  detail: {
    title: 'Revenue details',
    developerShare: 'Developer share',
    allowance: 'Allowance',
    allowanceNote: ' (included in revenue share)',
    tax: 'Tax',
    rate: 'Exchange rate',
    cash: 'Cash revenue',
    submittedTax: 'Tax paid',
    techFee: 'Technical service fee',
    adjust: 'Deduction',
    actual: 'Actual revenue',
    method: 'Invoice method',
    privateHint: 'View supplier name, bank and card number on the developer platform website.',
    steps: {
      start: 'Started',
      review: 'Finance review',
      paying: 'Paying',
      paid: 'Paid',
      payFail: 'Payment failed',
      reviewFail: 'Review rejected'
    }
  },
  appeal: {
    title: 'Appeal',
    reason: 'Reason',
    reasons: {
      abnormalFlow: 'Abnormal revenue',
      wrongCard: 'Wrong card number',
      bankChange: 'Bank change'
    },
    detail: 'Description',
    detailRequired: 'Please enter a description',
    detailMin: 'The description must be at least 8 characters',
    confirmTitle: 'Submit appeal',
    confirmContent:
      'The appeal will be handled manually by the platform and answered by email. Submit?',
    doneTitle: 'Submitted',
    doneContent: 'Appeal submitted. Please watch for the email reply.'
  },
  express: {
    title: 'Enter tracking number',
    hint: 'Please enter it carefully; it cannot be changed afterwards',
    placeholder: '8 to 20 letters or digits',
    invalid: 'Please enter a valid tracking number and check its length',
    confirmTitle: 'Confirm tracking number',
    confirmContent: 'Tracking number {id} cannot be changed after submission. Submit?',
    done: 'Tracking number submitted. Please follow the settlement progress.'
  },
  agreement: {
    title: 'Developer Incentive Program Service Agreement',
    agree: 'Agree',
    disagree: 'Disagree',
    loadFailed: 'Network error. Please refresh and try again.',
    loading: 'Loading...'
  }
}

export default income
