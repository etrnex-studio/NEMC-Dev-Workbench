/** 手机版其他资源：整合包、联机大厅商品、个性化皮肤的界面文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const resources: MessageSchema['resources'] = {
  common: {
    total: '{n} in total',
    back: 'Back',
    save: 'Save',
    search: 'Search',
    reset: 'Reset',
    confirm: 'OK',
    cancel: 'Cancel',
    actions: 'Actions',
    more: 'More',
    yes: 'Yes',
    no: 'No',
    top: 'Pinned',
    view: 'View',
    edit: 'Edit',
    update: 'Update',
    remove: 'Delete',
    feedback: 'View feedback',
    feedbackTitle: 'Review feedback:',
    submitReview: 'Submit for review',
    cancelReview: 'Withdraw review',
    online: 'Publish',
    weakOnline: 'Soft-unlisted',
    scheduled: 'Scheduled',
    scheduledAt: 'Scheduled publish time: {time}',
    cancelScheduleTitle: 'Cancel scheduled publish',
    cancelScheduleBody:
      'Current scheduled publish time: {time}. Confirming removes the schedule; you can set it again afterwards.',
    weakOnlineDone: 'Restored successfully',
    weakOnlineConfirm: 'Restore “{name}” to sale? Players can buy it again once restored.',
    onlineDone: 'Published',
    scheduleDone: 'Scheduled publish set',
    reviewSubmitted: 'The item has been submitted for review',
    repeatReview: 'Submit for review again?',
    queueTitle: 'Review queue notice',
    queueFallback: 'The review queue is long ({n} items). Continue submitting?',
    saved: 'Saved',
    done: 'Done',
    webOnly: 'Please do this on the web platform'
  },
  status: {
    combo: {
      online: 'Listed',
      accept: 'Approved',
      reject: 'Rejected',
      reviewing: 'In review',
      init: 'Draft'
    },
    item: {
      online: 'Published',
      accept: 'Reviewed - approved',
      reject: 'Reviewed - rejected',
      reviewing: 'In review',
      preparing: 'Processing',
      init: 'Not submitted',
      self_test: 'In self-test',
      appoint_online: 'Scheduled'
    },
    persona: { online: 'Live', accept: 'Reviewed', reviewing: 'In review', init: 'Not reviewed' }
  },
  types: {
    t1: 'Map',
    t2: 'add_ons',
    t3: 'Texture',
    t4: 'Skin',
    t5: 'Bundle',
    t6: 'Lobby',
    t7: 'Persona'
  },
  price: {
    diamond: '{n} diamonds',
    point: '{n} emeralds',
    types: { diamond: 'Diamond', point: 'Emerald', free: 'Free', nosale: 'No sale', gift: 'Gift' }
  },
  combo: {
    title: 'Combo packs',
    create: 'Create combo pack',
    openInvite: 'Open invite link',
    inviteTitle: 'Open a co-op combo pack invite link',
    invitePlaceholder: 'Paste the invite link copied from the web platform',
    inviteInvalid: 'The invite link could not be recognized',
    search: { keyword: 'Name/ID', keywordPlaceholder: 'Name or ID', status: 'Status', all: 'All' },
    columns: { name: 'Name', createdAt: 'Created', reviewAppliedAt: 'Submitted', status: 'Status' },
    actions: {
      exempt: 'Fast unlist',
      selfTest: 'Self-test',
      cancelSelfTest: 'End self-test',
      urgent: 'Expedite'
    },
    confirm: {
      selfTest: 'Submit “{name}” to the self-test environment?',
      selfTestDone: 'Self-test requested; check your platform messages for progress',
      cancelSelfTest: 'Cancel the self-test of “{name}”?',
      cancelSelfTestDone: 'Self-test cancelled',
      cancelReview: 'Withdraw the review of “{name}”?',
      cancelReviewDone: 'Review withdrawn',
      exemptInput: '{n} review-free soft-unlists left today. Enter the reason',
      urgentInput: 'Expedited reviews left: {n}. Enter the reason',
      exempt: 'Soft-unlist without review?',
      exemptDone: 'Soft-unlisted',
      urgentPlaceholder: 'Explain why the review should be expedited',
      urgentDone: 'Expedite requested; please wait for staff to process it!',
      reasonRequired: 'Please enter a reason'
    },
    edit: {
      titleNew: 'Create combo pack',
      titleEdit: 'Edit combo pack',
      toUnion: 'Convert to co-op combo pack',
      toUnionConfirm: 'A co-op combo pack cannot be converted back to a regular one. Continue?',
      guide:
        'See the combo pack guide for details (developer docs “Lesson 11.1 - Combo pack overview”)'
    },
    union: {
      steps: { s0: 'Add', s1: 'Lock', s2: 'Confirm', s3: 'Final', s4: 'Submit' },
      members: 'Members',
      invite: 'Invite link',
      refresh: 'Refresh',
      copy: 'Copy',
      copied: 'Invite link copied',
      expired: 'The invite link has expired; refresh it first',
      refreshConfirm:
        'The old link stops working after regeneration, and you can refresh again after one minute. Continue?',
      refreshed: 'Refreshed',
      minItems: 'A combo pack needs at least 3 mods',
      lock: 'Lock adding',
      open: 'Reopen adding',
      openConfirm: 'Reopening editing returns the flow to the “Add mods” step. Continue?',
      partnerConfirm: 'Confirm the pack contents',
      finalConfirm: 'Final confirm',
      finalConfirmText: 'Perform the final confirmation?',
      actionConfirm: 'Perform “{action}”?'
    },
    basic: {
      title: 'Basic info',
      id: 'Combo pack ID',
      packType: 'Pack type',
      name: 'Combo pack name',
      namePlaceholder: 'Enter the combo pack name',
      nameRequired: 'Enter the combo pack name',
      baseDiscount: 'Base discount',
      timeDiscount: 'Limited-time discount'
    },
    packTypes: { p0: 'Regular', p1: 'Skins only', p2: 'Maps only', p3: 'add_ons only' },
    discount: {
      tag: 'Discount: {percent}% price after discount {price} diamonds',
      add: 'Add discount',
      percent: 'Discount (%)',
      after: 'Discounted price ',
      period: 'Period',
      minPrice: 'The discounted combo pack price must be at least {n}',
      overlap: 'Periods must not overlap',
      needPeriod: 'Select the period',
      needBase: 'Enter the base discount',
      range: 'The discount must be between 50 and 100'
    },
    items: {
      title: 'Pack resources',
      sync: 'Sync core mod info',
      synced: 'Core mod info synced',
      add: 'Add resources',
      order: 'Order',
      orderTip: 'Resources are shown in this order',
      name: 'Name',
      developer: 'Developer',
      confirmed: 'Confirmed',
      type: 'Mod type',
      core: 'Core mod',
      price: 'Original price',
      status: 'Listing status',
      unlink: 'Remove',
      setCore: 'Set as core mod',
      empty: 'Please add resources',
      needCore: 'Select a core mod',
      count: 'A combo pack must contain 2-20 resources',
      unlinkedLocal: 'Removed; takes effect after saving'
    },
    pick: {
      title: 'Add resources to the combo pack',
      selected: 'Selected',
      keyword: 'Name/ID',
      keywordPlaceholder: 'Enter mod ID or name',
      type: 'Category',
      allTypes: 'All categories',
      name: 'Name',
      typeColumn: 'Category',
      createdAt: 'Created',
      reviewAppliedAt: 'Submitted',
      add: 'Add',
      unfinished: 'Changes unfinished',
      earlyAccess: 'Early access',
      limit: 'Up to 20 resources; {n} selected this time, {m} in total',
      mapOnce: 'Only one map mod is allowed',
      noLobby: 'Pure multiplayer lobby mods cannot be added',
      hasLobby: 'The pack contains a pure multiplayer lobby mod; remove it and add again',
      mapWithLobby: 'The pack already has a multiplayer lobby mod; map mods cannot be added',
      lobbyWithMap: 'The pack already has a map mod; multiplayer lobby mods cannot be added',
      duplicate: 'This resource is already in the pack'
    },
    listing: {
      title: 'Listing settings',
      weakOffline: 'Soft-unlist',
      reason: 'Soft-unlist reason',
      reasonRequired: 'Enter the soft-unlist reason'
    },
    info: { title: 'Details', required: 'Enter the details', placeholder: 'Describe the bundle' },
    summary: { title: 'Update notes', empty: 'No update notes' },
    images: {
      title: 'Images (click an image to replace it)',
      required: 'Please upload all images in the given sizes, thank you!',
      none: 'The platform returned no image slots'
    },
    video: {
      title: 'Video (click the video to replace it)',
      video: 'Video',
      cover: 'Cover',
      needCover: 'A video requires a cover image',
      needVideo: 'A cover image requires a video',
      codec: 'The video must be an H.264 mp4',
      ratio: 'The video must be 16:9'
    },
    detail: {
      title: 'Combo pack details',
      resources: 'Pack resources',
      gallery: '{name} gallery',
      video: '{name} video'
    }
  },
  lobby: {
    title: 'Lobby goods',
    columns: { name: 'Game name', online: 'Listed goods', stock: 'Goods in stock' },
    detail: 'View details',
    tabs: { show: 'Showcase', stock: 'Stock' },
    show: {
      saveSubmit: 'Save and submit for review',
      group: 'Category',
      editGroups: 'Edit categories',
      offline: 'Unlist',
      update: 'Update showcase',
      cancelSchedule: 'Cancel scheduled update',
      dialogName: 'goods',
      image: 'Image',
      order: 'Order',
      name: 'Name and ID',
      groupColumn: 'Category',
      price: 'Price',
      submitConfirm: 'Submitted goods go live in the client right away. Is everything correct?',
      unclassified: 'Some goods have no category; check before submitting'
    },
    groups: {
      title: 'Edit categories',
      tip: 'Drag to reorder',
      add: 'Add',
      placeholder: 'Category name',
      required: 'Category name cannot be empty',
      removeConfirm: 'Goods in deleted categories become uncategorized. Save anyway?'
    },
    stock: {
      add: 'Add goods',
      toWindow: 'Put in showcase',
      remove: 'Delete',
      price: 'Price',
      status: 'Status',
      uploading: 'Uploading',
      rejected: 'Rejected',
      reviewing: 'In review...',
      reedit: 'Edit again',
      selfTest: 'Self-test',
      cancelSelfTest: 'Cancel self-test',
      offline: 'Unlist'
    },
    batch: {
      needSelect: 'Select goods first',
      giftOffline: 'Gift goods {name} cannot be unlisted',
      giftRemove: 'Gift goods {name} cannot be deleted',
      title: 'Confirm',
      item: 'Goods: {name}',
      onlineCannotRemove: 'Listed goods cannot be deleted',
      removeWarning: 'Deletion cannot be undone; listed goods will not be deleted'
    },
    confirm: {
      reviewing: 'Submit goods {name} for review?',
      cancel_review: 'Withdraw the review of goods {name}?',
      online: 'Put goods {name} in the showcase?',
      offline: 'Unlist goods {name}?',
      self_test: 'Package goods {name} for self-test?',
      cancel_self_test: 'Cancel the self-test package of goods {name}?'
    },
    edit: {
      titleNew: 'Add goods',
      titleEdit: 'Edit goods',
      basic: 'Basic info',
      id: 'Goods ID',
      name: 'Name',
      brief: 'Summary',
      price: 'Price',
      diamondTip:
        'Diamond pricing requires bank card verification; apply for it under personal info on the web platform',
      limit: 'Purchase limit',
      limitNote: 'Note: -1 means unlimited',
      scene: 'Purchase scenes',
      scenes: { s1: 'Resource center showcase', s2: 'In-game showcase' },
      group: 'Category',
      editGroups: 'Edit categories',
      chargeType: 'Charge type',
      chargeDesc: 'Charge note',
      command: 'Command',
      info: 'Details',
      images: 'Images',
      cover: 'Cover',
      slider: 'Carousel {n}',
      required: {
        name: 'Enter the name',
        brief: 'Enter the summary',
        command: 'Enter the command',
        scene: 'Select at least one purchase scene',
        group: 'Select a category',
        chargeType: 'Select a charge type',
        chargeDesc: 'Enter the charge note',
        info: 'Enter the details'
      }
    },
    chargeTypes: { mods: 'Feature mod', multiplayerWorld: 'Multiplayer goods' },
    goodsDetail: { title: 'Goods details', gallery: 'Gallery', unlimited: 'Unlimited' }
  },
  persona: {
    title: 'Mobile persona skins',
    officialOnly: 'Only official accounts can manage persona skins',
    officialOnlyDesc:
      'This account is not official; the web platform does not offer this page either.',
    publish: 'Publish new resource',
    search: {
      id: 'Resource ID',
      idPlaceholder: 'Enter resource ID',
      name: 'Resource name',
      namePlaceholder: 'Enter resource name',
      status: 'Status'
    },
    columns: {
      id: 'Resource ID',
      name: 'Resource name',
      recommended: 'Recommended',
      createdAt: 'Uploaded',
      status: 'Status'
    },
    remind: 'Remind reviewers',
    reminded: 'Reminded',
    confirm: {
      submit: 'Submit “{name}” for review?',
      cancelReview: 'Withdraw the review of “{name}”?',
      remindConfirm: 'Remind reviewers about “{name}”?',
      remindDone: 'Reviewers have been reminded!',
      remove: 'You are deleting {name}. Deletion cannot be undone. Continue?',
      removed: '{name} has been deleted!'
    },
    edit: {
      titleNew: 'Publish new resource',
      titleEdit: 'Edit resource',
      unlock: 'Update',
      basic: 'Basic info',
      name: 'Resource name',
      id: 'Resource ID',
      recommended: 'Recommended',
      price: 'Price',
      chargeDesc: 'Charge note',
      manage: 'PE resource settings',
      category: 'Category',
      rarity: 'Rarity',
      parts: 'Parts - {group}',
      partPlaceholder: 'Enter the {name} part name',
      dyeing: 'Dye',
      dyeingPlaceholder: 'Enter a hex color code',
      info: 'Details',
      infoPlaceholder: 'Describe the suit',
      images: 'Images (click an image to replace it)',
      created: 'Created',
      required: {
        name: 'Enter the name',
        price: 'Select the price',
        chargeDesc: 'Enter the charge note',
        info: 'Enter the details',
        images: 'Please upload all images in the given sizes, thank you!'
      }
    },
    detail: { title: 'Suit details', price: 'Price', intro: 'Details', gallery: '{name} gallery' }
  }
}

export default resources
