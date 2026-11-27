/** 开发者中心：等级、月度贡献、信用分、协作成员的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const developer: MessageSchema['developer'] = {
  meta: 'Developer level, monthly contribution, credit score and collaborators',
  demoNotice:
    'Demo account: all data is fictional; write actions only change the demo data of this session.',
  tutorial: 'Level guide',
  total: '{n} in total',
  signedOut: {
    title: 'Not signed in to the developer platform',
    desc: 'Sign in to view your developer level, contribution and credit score, and to manage collaborators.',
    action: 'Add account'
  },
  failed: {
    title: 'Failed to load the developer center',
    desc: 'Something went wrong while reading your developer level. Please try again later.',
    retry: 'Reload'
  },
  hidden: {
    title: 'Developer levels are not available',
    desc: 'The developer platform has not enabled the developer level page for this account.'
  },
  tabs: {
    level: 'Base level',
    contribution: 'Monthly contribution',
    credit: 'Credit score',
    members: 'Collaborators',
    creditSub: '{n} pts'
  },
  level: {
    currentClass: 'Current tier',
    progress: 'Progress',
    exp: 'Experience',
    threshold: 'Next level at',
    full: 'Experience full',
    max: 'MAX',
    lv: 'LV.{n}',
    upgrade: 'Tier up next',
    next: 'Next tier',
    achieved: 'Tier-up task completed',
    pending: 'Tier-up task not completed',
    task: 'Complete the tier-up task:',
    topClass: 'You have reached the highest tier. Keep earning experience to reach MAX.'
  },
  contribution: {
    title: 'Monthly mod contribution',
    board: 'Mod board',
    month: '{month}/{year}',
    monthLabel: 'Month',
    achieved: 'Achievement unlocked: {name}',
    none: 'No data yet',
    noneDesc: 'No contribution data yet',
    idle: 'You have not made any contribution in {month}',
    rank: 'Rank',
    score: 'Contribution index',
    tiers: {
      t1: 'On top of the world',
      t2: 'Taking off',
      t3: 'Hard worker',
      t4: 'Lurking fish',
      t5: 'Lazy villager',
      none: 'No result'
    },
    board10: 'Mod contribution ranking',
    top10: 'Top 10 only',
    self: 'Me',
    empty: 'No ranking data this month',
    columns: {
      rank: 'Rank',
      developer: 'Developer',
      score: 'Contribution index'
    }
  },
  credit: {
    title: 'Current credit score',
    score: '{n}/12',
    status: { excellent: 'Excellent credit', good: 'Good credit', poor: 'Poor credit' },
    records: 'Violation records',
    columns: {
      date: 'Date',
      level: 'Violation level',
      description: 'Description',
      status: 'Status',
      actions: 'Actions'
    },
    recordStatus: { active: 'In effect', expired: 'Expired', unknown: 'Unknown' },
    date: '{m}/{d}/{y}',
    appeal: 'Appeal',
    appealDemo:
      'Appeals are not available for the demo account. Real accounts open the feedback page of the developer platform.',
    empty: 'No violation records'
  },
  members: {
    searchPlaceholder: 'Enter a member name',
    search: 'Search',
    selfCore: 'Add the game account under the same pass as a core member',
    selfCoreTitle: 'Core member',
    selfCoreOn: 'Add the game account under the same pass as a core member?',
    selfCoreOff: 'Remove the game account under the same pass from core members?',
    done: 'Done',
    add: 'Add member',
    limit: 'Collaborator limit reached (50). Remove a member before adding another.',
    columns: {
      member: 'Members ({n} collaborators)',
      core: 'Core member',
      developer: 'Co-development permission',
      beta: 'Mobile test tool sign-in',
      status: 'Member status',
      auth: 'Real-name status',
      actions: 'Actions'
    },
    yes: 'Yes',
    no: 'No',
    status: { pending: 'Pending', accepted: 'Accepted', rejected: 'Rejected', unknown: 'Unknown' },
    auth: { none: 'Not verified', waiting: 'Awaiting', done: 'Verified', unknown: 'Unknown' },
    actions: {
      permission: 'Permissions',
      remove: 'Remove member',
      revoke: 'Revoke',
      auth: 'Request real-name verification',
      more: 'More'
    },
    confirm: {
      ok: 'Confirm',
      removeTitle: 'Remove member',
      remove:
        'Remove member {name}? They will lose collaboration permissions and need a new invitation to regain them.',
      revokeTitle: 'Revoke invitation',
      revoke: 'Revoke the invitation to {name}? They will no longer be able to accept it.',
      authTitle: 'Request real-name verification'
    },
    removed: 'Member removed',
    revoked: 'Invitation revoked',
    authSent: 'Request sent',
    empty: 'No collaborators yet',
    noMatch: 'No matching members',
    addDialog: {
      title: 'Add member',
      desc: 'Enter the nickname of the member to add',
      placeholder: 'Enter a member nickname',
      exists: 'This member already exists. Locate them in the list',
      required: 'Enter a member nickname',
      searching: 'Searching…',
      found: 'Found:',
      confirmTitle: 'Add member',
      confirm:
        'Invite {name} as a collaborator? It takes effect after they accept on the developer platform.',
      added: 'Member added'
    },
    permission: {
      title: 'Member permissions',
      core: 'Set as core member',
      beta: 'Test launcher sign-in permission',
      developer: 'Co-development permission',
      develop: 'Allow configuration, deployment and hot updates during development',
      online: 'Allow console debugging after release',
      download: 'Allow downloading source files from the cloud list',
      replaceCoreTitle: 'Replace core member',
      replaceCore: 'Current core member: {current}. Replace the core member with {name}?',
      developerTitle: 'Set co-development permission',
      developerConfirm: 'Grant this member collaborative development permission?',
      riskTitle: 'Risk warning',
      risk: 'Warning: once enabled, the collaborator can download the source code directly, and the mod may be stolen.',
      save: 'Save and apply',
      saveTitle: 'Save member permissions',
      saveConfirm: 'Apply the following changes to {name}?',
      change: '{field}: {from} → {to}',
      success: {
        coreOn: 'Core member set',
        coreOff: 'Core member removed',
        betaOn: 'Test launcher sign-in permission granted',
        betaOff: 'Test launcher sign-in permission revoked',
        developerOn: 'Co-development permission granted',
        developerOff: 'Co-development permission revoked',
        updated: 'Updated'
      },
      ursInvalidTitle: 'Not eligible as a sub-account',
      ursInvalid: 'This account does not meet the requirements for a collaborator'
    }
  }
}

export default developer
