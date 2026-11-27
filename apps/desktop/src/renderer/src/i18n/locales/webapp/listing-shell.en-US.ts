/** 上架与资源管理共用的标签与弹窗文本：机器翻译，未经人工复审，不确定准确性。 */
import type { MessageSchema } from '../zh-CN'

const listingShell: MessageSchema['listingShell'] = {
  tabs: {
    listing: 'Listings',
    combos: 'Bundles',
    lobby: 'Lobby items',
    persona: 'Mobile skins'
  },
  review: {
    title: 'Notice',
    confirmBefore: 'Submit ',
    confirmAfter: ' for review?',
    explain: 'Add a note and submit',
    submit: 'Submit directly',
    submitWithText: 'Submit',
    textHint:
      'Use this to leave a note for reviewers when resubmitting after a rejection (up to 500 characters)'
  },
  schedule: {
    title: 'Publish {name}',
    toggle: 'Schedule',
    now: 'Publish now',
    later: 'Schedule',
    needTime: 'Please choose a publish time'
  }
}

export default listingShell
