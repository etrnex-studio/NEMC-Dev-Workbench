/** 其他资源（整合包、联机大厅、个性化皮肤）需要的运营配置与常量；由演示平台合并进 setting/common 与 mc_consts。全部虚构。 */
export const RESOURCES_DEMO_SETTINGS: Readonly<Record<string, Record<string, unknown>>> = {
  collection_setting: {
    self_test_switch: '1',
    combo_instruction_desc: '<p>整合包可以把多个资源组合销售，规则见开发者指南。</p>',
    combo_instruction_link: 'https://mc.163.com/dev/guide.html'
  },
  resource_option_text: {
    update_summary: '<p>更新纪要会展示给玩家，请简要说明本次更新内容。</p>'
  },
  item_price_setting: {
    resource_combine_pack_min_diamond: '100',
    combine_discount_instruction: '<p>折扣为百分数，90 表示九折。</p>',
    combine_pack_type_instruction: '<p>整合包类型由所含资源自动判断。</p>',
    new_price_rank_switch: '1'
  },
  resource_common_tips: {
    editImg_tip: '<p>图片需按槽位尺寸上传，大小不超过 10MB。</p>',
    uploadVideo_tip: '<p>视频为 mp4（H.264），画面 16:9，大小不超过 50MB。</p>',
    weak_offline_tip: '<p>弱下架后玩家无法再购买，已购玩家不受影响。</p>'
  },
  emerald_close_setting: { enabled: '1' }
}

/** mc_consts 中个性化皮肤用到的类型。 */
export const RESOURCES_DEMO_CONSTS = {
  pri_persona_type: {
    pe: [
      { id: 1, title: '头部' },
      { id: 2, title: '身体' }
    ]
  },
  sub_persona_type: {
    pe: {
      '1': [
        { id: 101, title: '帽子' },
        { id: 102, title: '发型' }
      ],
      '2': [
        { id: 201, title: '上衣' },
        { id: 202, title: '裤子' }
      ]
    }
  },
  pc_charge_type: ['mods', 'multiplayer world commodity']
} as const
