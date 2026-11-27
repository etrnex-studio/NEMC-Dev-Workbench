/** 玩家反馈、系统消息、问题与反馈中心的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const community: MessageSchema['community'] = {
  common: {
    total: '{n} in total',
    search: 'Search',
    confirm: 'OK',
    exported: 'Exported'
  },
  signedOut: {
    title: 'Not signed in to the developer platform',
    desc: 'Sign in or use demo data to view this page.',
    action: 'Add account'
  },
  images: { title: 'Image preview', count: '{index} / {total}' },
  reply: {
    confirmTitle: 'Confirm reply',
    confirm: 'A reply cannot be withdrawn after it is submitted. Please check the content:',
    submitted: 'Submitted'
  },
  detail: {
    close: 'Close details',
    stars: 'Player rating',
    replies: 'Developer reply',
    uid: 'UID {uid}',
    replyTo: 'Reply to {name}…',
    replyAgainTo: 'Reply to {name} again…'
  },
  feedback: {
    meta: 'Read and reply to player feedback, export refund remarks, and manage comments',
    tabs: { feedback: 'Player feedback', refund: 'Refund remarks', comment: 'Comments' },
    keyword: 'Mod ID or name',
    typePlaceholder: 'Filter by type',
    types: {
      '0': 'Bug report',
      '1': 'Gameplay suggestion',
      '2': 'Infringement notice',
      '3': 'Other',
      '4': 'Mod conflict',
      '5': '"My Hill" issue',
      '6': 'Performance'
    },
    replyAll: 'All reply states',
    replyCount: { '0': 'Not replied', '1': 'Replied once', '2': 'Replied twice' },
    server: { formal: 'Live server', tech: 'Pioneer test server' },
    exportAll: 'Export filtered feedback',
    exportHint: 'In-game logs attached to feedback are not included in bulk export',
    empty: 'No more feedback',
    columns: {
      item: 'Mod',
      createdAt: 'Date',
      type: 'Type',
      content: 'Content',
      images: 'Images',
      nickname: 'Player',
      status: 'Status'
    },
    conflictTypes: {
      '0': 'UI overlap',
      '1': 'Missing content',
      '2': 'Features interfere',
      '3': 'Other'
    },
    conflictLine: '{detail} (conflict: {types}; mods: {mods})',
    generateLog: 'Generate log',
    downloadLog: 'Download log',
    logPacking: 'The log is being packaged. Please try again later.',
    dialog: {
      itemId: 'Mod ID',
      hint: 'Your reply will be combined with the previous reply and sent by mail',
      submit: 'Send reply'
    }
  },
  refund: {
    platformAll: 'All platforms',
    reasonAll: 'All refund reasons',
    reasons: {
      expectation: 'Not what I expected',
      bugs: 'Too many bugs to play normally',
      mismatch: 'Content differs from the description',
      mistake: 'Bought by mistake',
      boring: 'Not fun',
      difficulty: 'Too difficult',
      performance: 'My device does not meet the requirements',
      other: 'Other (see remarks to the developer)'
    },
    exportAll: 'Export filtered data',
    empty: 'No data',
    columns: {
      item: 'Mod',
      platform: 'Platform',
      date: 'Refund date',
      reason: 'Reason',
      remarks: 'Remarks',
      nickname: 'Player',
      itemId: 'Mod ID'
    }
  },
  comment: {
    tags: {
      '0': 'Default',
      '10': 'Help request',
      '20': 'Review',
      '30': 'Guide',
      '40': 'Suggestion',
      '50': 'Discussion',
      '60': 'Mod conflict'
    },
    tagPlaceholder: 'Filter by comment type',
    repliedAll: 'All reply states',
    unreplied: 'Not replied',
    replied: 'Replied',
    exportAll: 'Export filtered comments',
    empty: 'No more comments',
    columns: {
      item: 'Mod',
      publishedAt: 'Date',
      tag: 'Type',
      content: 'Comment',
      stars: 'Rating',
      nickname: 'Player',
      status: 'Status'
    },
    dialog: {
      itemId: 'Mod ID',
      hint: 'The player is notified in game after you reply; each comment can be replied to once',
      submit: 'Send reply'
    }
  },
  mail: {
    meta: 'Announcements, review and income notices from the platform, and replies to your reports',
    nothing: 'No system messages',
    tabs: {
      all: 'All',
      unread: 'Unread',
      issue_feedback: 'Reports',
      system_notice: 'Announcements',
      review_notice: 'Review',
      important_notice: 'Important',
      income_notice: 'Income'
    },
    search: 'Search mail',
    markAll: 'Mark all read',
    markSelected: 'Mark as read',
    deleteRead: 'Delete read',
    importantGroup: 'Unread important notices',
    allGroup: 'All messages',
    time: {
      now: 'Just now',
      minutes: '{n} min ago',
      hours: '{n} h ago',
      days: '{n} days ago'
    },
    loadMore: 'Load more',
    publishedAt: 'Published {time}',
    delete: 'Delete',
    attachment: 'Attachment {n}: {name}',
    viewHistory: 'View all messages for this report',
    continue: 'Continue the conversation',
    noMatch: 'No matching mail',
    noneOfType: 'No messages of this type',
    pick: 'Select a message on the left',
    confirmTitle: 'System messages',
    markAllConfirm: 'Mark all unread system messages as read?',
    markSelectedConfirm: 'Mark the {n} selected messages as read?',
    marked: 'Marked as read',
    deleteReadConfirm: 'Delete the {n} selected read messages? This cannot be undone.',
    deleteCurrentConfirm: 'Delete this message? This cannot be undone.',
    deleted: 'Deleted'
  },
  support: {
    title: 'Help & feedback',
    meta: 'Answers to common questions, and reports to the platform team',
    tabs: { faq: 'FAQ', submit: 'Report a problem', record: 'Conversation' },
    faq: {
      search: 'Search by keyword',
      hits: '{current}/{total}',
      empty: 'No FAQ entries',
      welcome: 'Welcome to the help center',
      welcomeDesc: 'Pick a question on the left or search for answers',
      other: 'Report another problem'
    },
    form: {
      types: {
        suggestion: 'Feature suggestion',
        bug: 'Bug report',
        review: 'Review issue',
        plagiarism: 'Plagiarism report',
        server: 'Server issue',
        email: 'Developer mailbox',
        other: 'Other'
      },
      functions: {
        modsdk: 'Modsdk',
        apollo: 'Apollo',
        mcstudio: 'MCStudio',
        platform: 'Developer platform',
        other: 'Other features',
        serverBug: 'Bug report',
        machine: 'Machine request',
        settle: 'Second onboarding review',
        price: 'Pricing'
      },
      notice: 'This form is only for reporting problems and faults.',
      type: 'Type',
      function: 'Category',
      desc: 'Description',
      descPlaceholder: 'Describe the problem, the steps to reproduce it and what you expected',
      descRequired: 'Please enter a description',
      contact: 'Contact',
      otherContact: 'Use another contact method',
      contactPlaceholder: 'Leave empty to use your developer platform email',
      attachmentHint:
        'Attachments are not supported yet. For attachments, credit deduction appeals or unfair competition reports, please use the developer platform website.',
      submit: 'Submit',
      received: 'We have received your report. Thank you for supporting Minecraft China.',
      feedbackId: 'Report ID: {id}',
      viewHistory: 'View history',
      again: 'Submit another',
      continueTitle: 'Report ID: {id}'
    },
    history: {
      placeholder: 'Report ID',
      intro: 'Enter a report ID to view the conversation',
      empty: 'No messages yet',
      official: 'Official reply',
      developer: 'Developer',
      continue: 'Reply'
    }
  }
}

export default community
