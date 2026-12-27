/** 手机版组件上架管理的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'
import detail from './listing-detail.en-US'
import dialogs from './listing-dialogs.en-US'

const listing: MessageSchema['listing'] = {
  meta: 'Mobile components · {n} in total',
  quota: {
    label: 'Submission quota',
    pools: { skin: 'Skin', nonSkin: 'Non-skin' },
    usedPrefix: 'Used',
    limitPrefix: 'Limit',
    unlimited: 'Unlimited'
  },
  publish: 'Publish new resource',
  refresh: 'Refresh',
  playPlan: 'Batch join Play Plan',
  demoNotice:
    'Demo account: every action only changes local demo data and never contacts the developer platform.',
  signedOut: {
    title: 'No developer platform account signed in',
    desc: 'Sign in or use the demo data to manage mobile components.',
    action: 'Add account'
  },
  filters: {
    keyword: 'Name or component ID',
    status: 'Status',
    type: 'Select resource type',
    playPlan: 'Play plan',
    allStatus: 'All statuses',
    allType: 'All',
    yes: 'Yes',
    no: 'No',
    search: 'Search'
  },
  types: {
    map: 'Map',
    addon: 'Add-on',
    texture: 'Texture & shader',
    skin: 'Skin',
    gift: 'Gift pack',
    lobby: 'Online lobby',
    persona: 'Persona',
    prerequisite: 'Prerequisite mod'
  },
  status: {
    online: 'Online',
    accepted: 'Approved',
    rejected: 'Rejected',
    reviewing: 'Reviewing',
    preparing: 'Processing',
    draft: 'Draft',
    scheduled: 'Scheduled',
    selfTest: 'Self-test',
    selfTestPreparing: 'Processing',
    onlinePreparing: 'Processing',
    unknown: 'Unknown',
    syncSuffix: ' (dual sync)'
  },
  columns: {
    name: 'Resource name',
    type: 'Resource type',
    rating: 'Mod pool tier',
    createdAt: 'Published',
    submittedAt: 'Submitted',
    status: 'Status',
    actions: 'Actions'
  },
  tags: { unfinished: 'Unfinished changes', earlyAccess: 'Early access', demo: 'Trial' },
  total: '{n} in total',
  empty: 'No data',
  loadFailed: 'Network error, please try again later',
  actions: {
    view: 'View',
    update: 'Update',
    adjustPrice: 'Adjust price',
    exemptWeakOffline: 'Exempt soft delist',
    edit: 'Edit',
    syncPcCreate: 'Create PC sync mod',
    syncPc: 'Sync PC',
    feedback: 'View feedback',
    offlineReason: 'Delist feedback',
    scheduled: 'Scheduled',
    online: 'Go online',
    weakOffline: 'Soft delist',
    weakOfflinePe: 'PE soft delist',
    weakOfflinePc: 'PC soft delist',
    selfTest: 'Machine-check self test',
    cancelSelfTest: 'Cancel self test',
    applyReview: 'Submit for review',
    cancelReview: 'Withdraw review',
    copy: 'Copy',
    urgent: 'Request expedite',
    perfExempt: 'Request one-time performance exemption',
    selfTestNoCheck: 'Self test without machine check',
    perfService: 'Request performance optimization',
    lobbyConfig: 'Operations config (trial)',
    storageSort: 'Storage data sort config',
    viewData: 'Analytics',
    delete: 'Delete',
    more: 'More',
    scheduledTip: 'Scheduled online time: {time}'
  },
  confirm: { title: 'Notice', ok: 'OK' },
  flows: {
    repeatReview: 'Submit for review again?',
    reviewDone: 'The item has been submitted for review',
    scopeRequired: 'Please select the detection scope',
    relatedOffline: 'The related item {id} has not requested a soft delist yet. Handle it now?',
    goHandle: 'Handle',
    queueTitle: 'Queue notice',
    queueFallback: '{n} components are queued for machine check and it may take a while. Continue?',
    cancelReview: 'Withdraw the review of “{name}”?',
    cancelReviewDone: 'Review withdrawn',
    cancelSelfTest: 'Cancel the self test of “{name}”?',
    cancelSelfTestDone: 'Self test request cancelled',
    selfTest: 'Submit “{name}” to the self-test environment?',
    selfTestDone: 'Self test requested. Watch your platform messages for progress',
    urgentPlaceholder: 'Explain why the review should be expedited',
    urgentRemain: 'Expedited reviews left: {count}',
    reasonRequired: 'The reason cannot be empty',
    urgentConfirm: 'Request an expedited review for "{name}"? This cannot be withdrawn.',
    urgentDone: 'Expedite requested, please wait for staff to handle it!',
    onlineConfirm: 'List "{name}" now?',
    scheduleConfirm: 'Schedule "{name}" to go on sale at {time}?',
    onlineDone: 'Online now',
    scheduleDone: 'Scheduled successfully',
    weakOfflineConfirm: 'Run "{action}" on "{name}"?',
    weakOfflineDone: 'Soft delisted',
    weakOfflineBothDone: 'Soft delisted on both PE and PC',
    cancelScheduleTitle: 'Cancel scheduled online',
    cancelScheduleBody:
      'Current scheduled online time: {time}\nConfirm to remove the schedule; you can set it again later.',
    cancelScheduleDone: 'Schedule cancelled',
    exemptPrompt: '{n} review-exempt soft delists left today. Enter the reason for the soft delist',
    exemptConfirm: 'Soft-unlist without review?',
    exemptDone: 'Review-exempt soft delist done',
    deleteBody: 'You are deleting: “{name}”\nDeleted content cannot be restored. Delete?',
    deleteDone: '{name} has been deleted!',
    copyDone: 'New mod copied',
    copyPriceType: 'The price type of this content is no longer available, so it cannot be copied',
    perfExemptSubmitted: 'The performance exemption of this mod is under review',
    perfExemptAccepted:
      'The performance exemption of this mod was approved. Submit the performance retest in time',
    perfServiceEvaluating:
      'Engineers are evaluating optimization options for your mod. The plan and suggestions will be sent to your email soon.',
    dataNotReady: 'Not enough data for a new item yet, please wait',
    pcFlowWeb: 'Create and edit PC sync mods on the developer platform website.',
    syncPcSuitable: 'I have adapted it for PC controls, create the PC sync mod'
  },
  links: {
    label: 'Linked local projects',
    title: 'Linked local projects',
    open: 'Open project',
    openFolder: 'Open folder'
  },
  itemSelect: {
    placeholder: 'Search mod name or enter mod ID',
    manual: 'Use mod ID: {id}',
    empty: 'No matching mods; you can type a numeric ID directly'
  },
  dialogs,
  detail
}

export default listing
