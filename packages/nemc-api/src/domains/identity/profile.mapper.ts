import { asArray, asRecord, readFlag, readNumber, readString } from '../../mapping/read'
import type { AccountProfile, AvatarReview } from './identity.types'

const REVIEW: Readonly<Record<string, AvatarReview>> = {
  reviewing: 'reviewing',
  accept: 'accepted',
  refuse: 'refused'
}

/** 网页端“开发者等级”：developer_class 中 class 相同的第一项名称 + "lv." + 等级。 */
export function developerLevelText(level: unknown, consts: unknown): string {
  const own = asRecord(level)
  const currentClass = readNumber(own['current_class'])
  const currentLevel = readNumber(own['current_level'])
  if (!currentClass || !currentLevel) return ''
  const found = asArray(asRecord(consts)['developer_class'])
    .map((c) => asRecord(c))
    .find((c) => readNumber(c['class']) === currentClass)
  return found ? `${readString(found['class_name'])}lv.${currentLevel}` : ''
}

export interface ProfileParts {
  readonly me: unknown
  readonly author: unknown
  readonly levelSetting: unknown
  readonly level: unknown
  readonly consts: unknown
}

/**
 * 只读取网页端“个人信息”中不涉及人身信息的字段；
 * 实名、手机、QQ、邮箱、开发者 ID 与银行卡至代扣代缴授权书的各项一律不映射。
 */
export function toAccountProfile(parts: ProfileParts): AccountProfile {
  const me = asRecord(parts.me)
  const author = asRecord(parts.author)
  const role = readNumber(me['role'])
  return {
    nickname: readString(me['nickname']),
    role: role === 1 ? 'developer' : role === 2 ? 'uploader' : 'unknown',
    avatarUrl: readString(author['head_img']) || readString(me['head_img']),
    avatarReview: REVIEW[readString(author['status'])] ?? 'unknown',
    authorInfoHtml: readString(author['content']),
    playerNickname: readString(asRecord(me['bind_player'])['nickname']),
    officialAuthority: readString(me['official_authority']),
    official: readFlag(me['official']),
    level: readString(me['level']),
    exp: readNumber(me['exp']),
    onsaleItemCount: readNumber(me['onsale_item_count']),
    uploadMax: readNumber(me['up_max']),
    deposit: readNumber(asRecord(me['promotion_banner_user_info'])['deposit']),
    income: readNumber(me['income']),
    unextractedIncome: readNumber(me['unextract_income']),
    newLevelSystem: readFlag(asRecord(parts.levelSetting)['new_level_show_page']),
    developerLevel: developerLevelText(parts.level, parts.consts)
  }
}
