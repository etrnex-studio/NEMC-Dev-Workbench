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
  dataTitle: 'Latest data (up to yesterday)',
  dataMore: 'Data analysis',
  stats: {
    monthDiamond: 'Diamonds this month',
    dayDiamond: 'Diamonds yesterday',
    monthDownload: 'Downloads this month',
    dayDownload: 'Downloads yesterday'
  },
  ref: {
    lastMonth: 'last month',
    avg14: 'the 14-day average'
  },
  trend: {
    up: '↑ Above {ref} {n}',
    flat: '→ Same as {ref} {n}',
    down: '↓ Below {ref} {n}'
  },
  worksTitle: 'Recent works',
  worksAll: 'Listing',
  worksEmpty: 'No components yet',
  todoTitle: 'To do',
  todoEmpty: 'Nothing to handle',
  todo: {
    rejected: '{n} components were rejected',
    draft: '{n} components are waiting to be submitted',
    mail: '{n} unread system messages',
    activity: 'New campaigns are available',
    credit: 'Credit score has updates',
    wishlist: 'Wishlist analysis is now available'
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
