/** 首页的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const home: MessageSchema['home'] = {
  greeting: {
    morning: 'Good morning, {name}',
    noon: 'Good day, {name}',
    afternoon: 'Good afternoon, {name}',
    evening: 'Good evening, {name}'
  },
  counters: {
    online: 'Listed',
    reviewing: 'In review',
    mail: 'Unread'
  },
  prev: 'Previous',
  next: 'Next',
  open: 'Open',
  noBanner: 'No campaigns right now',
  dataTitle: 'Overview',
  dataHint: 'Up to yesterday',
  dataMore: 'Analytics',
  stats: {
    monthDiamond: 'Diamonds · month',
    dayDiamond: 'Diamonds · yesterday',
    monthDownload: 'Downloads · month',
    dayDownload: 'Downloads · yesterday'
  },
  ref: {
    lastMonth: 'vs last mo',
    avg14: 'vs 14d avg'
  },
  trend: {
    up: '↑ {n}',
    flat: '→ {n}',
    down: '↓ {n}'
  },
  worksTitle: 'Recent works',
  worksAll: 'Listing',
  worksEmpty: 'No components yet',
  todoTitle: 'To do',
  todoEmpty: 'Nothing to handle',
  todo: {
    rejected: '{n} rejected',
    draft: '{n} awaiting submission',
    mail: '{n} unread messages',
    activity: 'New campaigns',
    credit: 'Credit score update',
    wishlist: 'Wishlist analysis open'
  },
  newsTitle: 'News',
  newsEmpty: 'No news yet',
  activityTitle: 'Platform campaigns',
  signedOut: {
    title: 'Not signed in to a developer account',
    desc: 'Sign in or try demo data to see your latest metrics, recent works, to-do items and platform updates here.',
    action: 'Add account'
  }
}

export default home
