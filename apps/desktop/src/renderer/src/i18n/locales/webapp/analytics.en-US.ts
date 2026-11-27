/** 数据分析与作品榜单的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const analytics: MessageSchema['analytics'] = {
  meta: 'Data for mobile mods, ads, lobby goods and developer accounts',
  demoNotice: 'Demo account: all data is fictional and only for trying the interface.',
  hidden: {
    title: 'Data analysis is not available for this account',
    desc: 'The developer platform has not enabled data analysis for this account yet.'
  },
  signedOut: {
    title: 'Not signed in to the developer platform',
    desc: 'Add an account to view data analysis and rankings for your works.',
    action: 'Add account'
  },
  categories: {
    pe: 'Mods',
    adv: 'Ads',
    lobby: 'Lobby goods',
    dape: 'Developer account'
  },
  platform: 'Mobile',
  pages: {
    track: 'Tracking',
    summary: 'Summary',
    months: 'Monthly summary',
    wishlist: 'Wishlist',
    refunds: 'Refunds',
    performance: 'Performance'
  },
  common: {
    total: '{n} items in total',
    date: 'Date',
    export: 'Export',
    exported: 'Exported: {path}',
    noData: 'No data',
    startDate: 'Start date',
    endDate: 'End date',
    startMonth: 'Start month',
    endMonth: 'End month',
    to: 'to'
  },
  range: {
    lastDays: 'Last {n} days',
    yesterday: 'Yesterday',
    thisMonth: 'This month',
    months3: 'Last 3 months',
    months6: 'Last 6 months',
    months12: 'Last 12 months',
    tooLong: 'The range cannot exceed {n} days',
    tooLongMonths: 'The range cannot exceed {n} months',
    limit: 'This analysis only supports data after {date}',
    longDate: '{m}/{d}/{y}'
  },
  metrics: {
    buys: 'New purchases',
    downloads: 'Total sales',
    diamonds: 'Revenue',
    points: 'Emeralds',
    dau: 'DAU',
    refundRate: 'Refund rate',
    playtime: 'Avg. playtime (min)',
    follows: 'New followers',
    shows: 'Impressions',
    fans: 'Followers',
    wishlistAdds: 'Wishlist adds',
    wishlistRemoves: 'Wishlist removals',
    wishlistPurchases: 'Wishlist conversions',
    wishlistGifts: 'Wishlist gifts'
  },
  refundRateHint: 'Share of mod orders sold that day that have been confirmed as refunded',
  track: {
    statsTitle: 'Statistics',
    detailTitle: 'Details of all resources',
    emptyTitle: 'No data',
    emptyDesc: 'You have not published any works, so there is nothing to track',
    emptyHint: 'Click “Publish new resource” at the top right of the square page to publish',
    line: 'Line chart',
    pie: 'Pie chart',
    zeroTitle: 'Mods with a value of 0:',
    daily: 'Daily total'
  },
  compare: {
    label: 'Compare',
    query: 'Resources',
    top: 'Top 10',
    daily: 'Daily total',
    add: 'Add comparison',
    addResource: 'Add resource',
    addModule: 'Add mod',
    remove: 'Remove',
    needItems: 'Select resources first',
    emptyHint:
      'No resources to compare yet. Use "Add comparison" to pick some, or "Top 10" for the top items of the current metric',
    topApplied: 'Switched to the top {n} of the current metric',
    topEmpty: 'The platform returned no Top 10 data. Your selection is kept.',
    title: 'Comparison settings',
    placeholder: 'Search names by prefix',
    lobbyPlaceholder: 'Search lobby goods by name prefix',
    selected: 'Selected {n}/{max}',
    clear: 'Clear selection',
    recent: 'Recent',
    mine: 'My mods',
    overLimit: 'You cannot select more than {n} resources',
    loading: 'Loading, please wait',
    confirm: 'Confirm',
    cancel: 'Cancel'
  },
  columns: {
    date: 'Date',
    itemId: 'Resource ID',
    itemName: 'Resource name',
    uploadTime: 'Uploaded',
    buys: 'New purchases',
    downloads: 'Total sales',
    diamonds: 'Revenue',
    points: 'Emeralds',
    dau: 'DAU',
    playtime: 'Avg. playtime (min)',
    refundRate: 'Refund rate',
    follows: 'New followers',
    itemFollows: 'New mod followers',
    advStart: 'Start time',
    advEnd: 'End time',
    shows: 'Impressions',
    goodsId: 'Goods ID',
    goodsName: 'Goods name',
    developerId: 'Developer account ID',
    nickname: 'Nickname',
    fans: 'Account followers',
    wishlistAdds: 'Wishlist adds',
    wishlistRemoves: 'Wishlist removals',
    wishlistPurchases: 'Wishlist conversions',
    wishlistGifts: 'Wishlist gifts',
    month: 'Month',
    totalDiamonds: 'Diamond turnover',
    sharableFlow: 'Shareable turnover',
    developerShare: 'Developer share',
    avgDau: 'Avg. daily active',
    avgDayBuys: 'Avg. daily purchases',
    mau: 'Monthly active',
    monthShows: 'Impressions',
    advCpm: 'Revenue per impression',
    advIncome: 'Ad revenue this month',
    notCalculated: 'Not calculated yet',
    refunds: 'Refunds that day',
    reason: 'Refund reason',
    reasonCount: 'Refunds for this reason',
    reasonRate: 'Share of the day'
  },
  summary: {
    noData: 'No data for the selected period'
  },
  wishlist: {
    statsTitle: 'Wishlist data',
    detailTitle: 'Wishlist details of all resources'
  },
  perf: {
    title: 'Mod performance query',
    single: 'Single mod',
    singleHint: 'Query all detailed stutter information of one mod',
    multi: 'Multiple mods',
    multiHint: 'Query performance of several mods at once for comparison',
    singleTitle: '{from}~{to} mod stutter data　mod ID: {id}',
    multiTitle: '{from}~{to} mod performance data',
    empty: 'Add mods to query performance data',
    columns: {
      date: 'Date',
      fps: 'Avg. FPS during stutter',
      fpsHint:
        'FPS of the stuttering frame (shows whether players saw an FPS drop; can help prioritize fixes)',
      avgTime: 'Avg. stutter time (s)',
      avgTimeHint:
        'Frame time of the stuttering function; use with the block probe to find hot logic',
      count: 'Stutters',
      countHint: 'Functions whose frame time online exceeded 0.3 s',
      module: 'Module',
      funcName: 'Function',
      itemId: 'Resource ID',
      itemName: 'Mod name',
      loadTime: 'Avg. load time (predicted)',
      forecastFps: 'Avg. FPS (predicted)',
      forecastHint: 'Predicted from big data, for reference only',
      memory: 'Avg. peak memory',
      total: 'Total stutters'
    }
  },
  item: {
    back: 'Back',
    title: 'Component data',
    id: 'Mod ID: {id}',
    rating: 'Rating: ',
    type: 'Resource type',
    status: 'Mod status',
    statsTitle: 'Statistics',
    defaultHint: 'The last 7 days are queried by default',
    pass: 'Beats {n}% of similar works',
    self: 'This mod',
    peer: 'Similar works',
    sentence: '{metric} {value} beats {n}% of similar works',
    detailTitle: 'Details of all resources',
    missing: 'Go back and select a mod to view',
    unknown: '-'
  },
  rank: {
    meta: 'Download, best-seller, trending and search rankings for mobile works',
    tabs: {
      charts: 'Mobile charts',
      hot: 'Trending on mobile',
      search: 'Hot searches',
      fresh: 'Hot new releases'
    },
    freshHint: 'New mods worth watching from the past week',
    categories: {
      mod: 'Mods',
      map: 'Maps',
      texture: 'Textures and shaders',
      lobby: 'Lobby'
    },
    boards: {
      free: 'Top free',
      paid: 'Top grossing'
    },
    columns: {
      rank: 'Rank',
      name: 'Name',
      place: 'Rank',
      module: 'Mod',
      hotRank: 'Trending rank',
      playtime: 'Avg. playtime (min)',
      rating: 'Rating and reviews',
      updated: 'Latest version',
      keyword: 'Search keyword',
      trend: 'Search trend (7 days)',
      index: 'Search index'
    },
    developer: 'Developer: {name}',
    minutes: '{n} min',
    typeAvg: 'Category average {n} min',
    remarks: '{n} reviews in the last 7 days',
    sinceUpdate: 'Updated {n} days ago',
    none: '--',
    tags: {
      newEntry: 'New entry',
      tenThousand: '10k+ reviews',
      thousand: '1k+ reviews',
      onRank: 'Ranked {n} days'
    },
    period: {
      placeholder: 'Select a ranking period',
      label: '{year} issue {n} {from}-{to}'
    },
    card: {
      noImage: 'No image',
      rating: 'Rating:',
      downloads: 'Downloads:',
      playtime: 'Avg. playtime: {n}'
    },
    empty: 'No data'
  }
}

export default analytics
