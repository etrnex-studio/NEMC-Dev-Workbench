// 本文件由 tools/codegen/generate-endpoints.ts 生成，请勿手动修改。
// 数据来源：./catalog.json（旧项目静态审计的事实数据，证据等级见 docs/internal/platform/README.md §7）。
import type { Endpoint, PathArg } from './endpoint'

/** commerce · POST */
export const applyReviewActivity = {
  board: 'commerce',
  name: 'applyReviewActivity',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "activities/pe-review-activities/"+encodeURIComponent(e)+"/modules/"+encodeURIComponent(t)+"/join/"
} satisfies Endpoint

/** commerce · POST */
export const cancelJoinDiscountActivity = {
  board: 'commerce',
  name: 'cancelJoinDiscountActivity',
  method: 'POST',
  methodVerified: true,
  path: (): string => "activities/discount_activities/cancel_join/"
} satisfies Endpoint

/** commerce · POST */
export const confirmBatchGiftPay = {
  board: 'commerce',
  name: 'confirmBatchGiftPay',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "batch-gift/orders/"+encodeURIComponent(e)+"/pay"
} satisfies Endpoint

/** commerce · POST */
export const createBatchGiftOrder = {
  board: 'commerce',
  name: 'createBatchGiftOrder',
  method: 'POST',
  methodVerified: true,
  path: (): string => "batch-gift/upload"
} satisfies Endpoint

/** commerce · POST */
export const deleteBatchGiftOrder = {
  board: 'commerce',
  name: 'deleteBatchGiftOrder',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "batch-gift/orders/"+encodeURIComponent(e)+"/delete"
} satisfies Endpoint

/** commerce · GET */
export const getAuctionHistoryData = {
  board: 'commerce',
  name: 'getAuctionHistoryData',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-banner/auction/"+encodeURIComponent(e)+"/history_data/"
} satisfies Endpoint

/** commerce · GET */
export const getBatchGiftDetail = {
  board: 'commerce',
  name: 'getBatchGiftDetail',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "batch-gift/orders/"+encodeURIComponent(e)
} satisfies Endpoint

/** commerce · GET */
export const getBatchGiftList = {
  board: 'commerce',
  name: 'getBatchGiftList',
  method: 'GET',
  methodVerified: true,
  path: (): string => "batch-gift/orders"
} satisfies Endpoint

/** commerce · GET* */
export const getBatchGiftReport = {
  board: 'commerce',
  name: 'getBatchGiftReport',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "batch-gift/orders/"+encodeURIComponent(e)+"/report"
} satisfies Endpoint

/** commerce · GET */
export const getBatchGiftTemplate = {
  board: 'commerce',
  name: 'getBatchGiftTemplate',
  method: 'GET',
  methodVerified: true,
  path: (): string => "batch-gift/template"
} satisfies Endpoint

/** commerce · GET */
export const getCouponActivity = {
  board: 'commerce',
  name: 'getCouponActivity',
  method: 'GET',
  methodVerified: true,
  path: (): string => "activities/coupon_activities/current/"
} satisfies Endpoint

/** commerce · GET */
export const getCouponDetail = {
  board: 'commerce',
  name: 'getCouponDetail',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-coupon/detail/"+encodeURIComponent(e)+"/"
} satisfies Endpoint

/** commerce · GET */
export const getDataReport = {
  board: 'commerce',
  name: 'getDataReport',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-banner/auction/use_data/"+encodeURIComponent(e)+"/detail"
} satisfies Endpoint

/** commerce · GET */
export const getDiscountActivity = {
  board: 'commerce',
  name: 'getDiscountActivity',
  method: 'GET',
  methodVerified: true,
  path: (): string => "activities/discount_activities/current/"
} satisfies Endpoint

/** commerce · GET */
export const getDiscountActivityCandidate = {
  board: 'commerce',
  name: 'getDiscountActivityCandidate',
  method: 'GET',
  methodVerified: true,
  path: (): string => "activities/discount_activities/candidates/"
} satisfies Endpoint

/** commerce · GET */
export const getDiscountActivityItems = {
  board: 'commerce',
  name: 'getDiscountActivityItems',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "activities/discount_activities/current/modules/"+encodeURIComponent(e)+"/items/"
} satisfies Endpoint

/** commerce · GET* */
export const getGoodGroups = {
  board: 'commerce',
  name: 'getGoodGroups',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "goods/multi/"+encodeURIComponent(e)+"/groups/"
} satisfies Endpoint

/** commerce · GET* */
export const getGoodGroupsByGameType = {
  board: 'commerce',
  name: 'getGoodGroupsByGameType',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/groups/"
} satisfies Endpoint

/** commerce · GET* */
export const getGoodsDetail = {
  board: 'commerce',
  name: 'getGoodsDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "goods/multi/"+encodeURIComponent(e)+"/gid/"+encodeURIComponent(t)
} satisfies Endpoint

/** commerce · GET* */
export const getGoodsDetailByGameType = {
  board: 'commerce',
  name: 'getGoodsDetailByGameType',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/gid/"+encodeURIComponent(n)
} satisfies Endpoint

/** commerce · GET* */
export const getGoodsInfo = {
  board: 'commerce',
  name: 'getGoodsInfo',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "goods/"+encodeURIComponent(e)+"/goods_info/"
} satisfies Endpoint

/** commerce · GET* */
export const getGoodsList = {
  board: 'commerce',
  name: 'getGoodsList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg | undefined): string => "goods/multi/"+encodeURIComponent(e)+(t?"/show-window":"/")
} satisfies Endpoint

/** commerce · GET* */
export const getGoodsListByGameType = {
  board: 'commerce',
  name: 'getGoodsListByGameType',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg | undefined): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+(n?"/show-window":"/")
} satisfies Endpoint

/** commerce · GET* */
export const getGoodsSummary = {
  board: 'commerce',
  name: 'getGoodsSummary',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "goods/"+encodeURIComponent(e)+"/summary"
} satisfies Endpoint

/** commerce · GET */
export const getIncentAcDetail = {
  board: 'commerce',
  name: 'getIncentAcDetail',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "incentive_fund/activity/"+encodeURIComponent(e)+"/"
} satisfies Endpoint

/** commerce · GET */
export const getIncentiveActivityList = {
  board: 'commerce',
  name: 'getIncentiveActivityList',
  method: 'GET',
  methodVerified: true,
  path: (): string => "incentive_fund/activity_list"
} satisfies Endpoint

/** commerce · GET */
export const getIncentiveFundConfig = {
  board: 'commerce',
  name: 'getIncentiveFundConfig',
  method: 'GET',
  methodVerified: true,
  path: (): string => "incentive_fund/get_incentive_fund_config"
} satisfies Endpoint

/** commerce · GET */
export const getIncentiveHistoryList = {
  board: 'commerce',
  name: 'getIncentiveHistoryList',
  method: 'GET',
  methodVerified: true,
  path: (): string => "incentive_fund/detail"
} satisfies Endpoint

/** commerce · GET* */
export const getIncomes = {
  board: 'commerce',
  name: 'getIncomes',
  method: 'GET',
  methodVerified: false,
  path: (): string => "incomes/"
} satisfies Endpoint

/** commerce · GET* */
export const getIncomesDetail = {
  board: 'commerce',
  name: 'getIncomesDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "incomes/"+encodeURIComponent(e)
} satisfies Endpoint

/** commerce · GET */
export const getModuleActivity = {
  board: 'commerce',
  name: 'getModuleActivity',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "activities/pe-review-activities/"+encodeURIComponent(e)+"/modules/"+encodeURIComponent(t)+"/candidates/"
} satisfies Endpoint

/** commerce · GET */
export const getModuleActivityDetail = {
  board: 'commerce',
  name: 'getModuleActivityDetail',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "activities/pe-review-activities/"+encodeURIComponent(e)+"/"
} satisfies Endpoint

/** commerce · GET */
export const getMyApplyList = {
  board: 'commerce',
  name: 'getMyApplyList',
  method: 'GET',
  methodVerified: true,
  path: (): string => "promotion-banner/user-applications/"
} satisfies Endpoint

/** commerce · GET */
export const getPositon = {
  board: 'commerce',
  name: 'getPositon',
  method: 'GET',
  methodVerified: true,
  path: (): string => "promotion-banner/positions/"
} satisfies Endpoint

/** commerce · GET */
export const getPromotionCoupon = {
  board: 'commerce',
  name: 'getPromotionCoupon',
  method: 'GET',
  methodVerified: true,
  path: (): string => "promotion-coupon/total_promotion_coupons/"
} satisfies Endpoint

/** commerce · GET */
export const getPromotionCouponRecord = {
  board: 'commerce',
  name: 'getPromotionCouponRecord',
  method: 'GET',
  methodVerified: true,
  path: (): string => "promotion-coupon/used_promotion_coupons/"
} satisfies Endpoint

/** commerce · GET */
export const getReviewActivity = {
  board: 'commerce',
  name: 'getReviewActivity',
  method: 'GET',
  methodVerified: true,
  path: (): string => "activities/pe-review-activities/"
} satisfies Endpoint

/** commerce · GET* */
export const getServerActivity = {
  board: 'commerce',
  name: 'getServerActivity',
  method: 'GET',
  methodVerified: false,
  path: (): string => "activities/game_gift_activities/current/"
} satisfies Endpoint

/** commerce · GET* */
export const getServerActivityApplyList = {
  board: 'commerce',
  name: 'getServerActivityApplyList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "activities/game_gift_activities/"+encodeURIComponent(e)+"/applies/"
} satisfies Endpoint

/** commerce · GET */
export const getSwitch = {
  board: 'commerce',
  name: 'getSwitch',
  method: 'GET',
  methodVerified: true,
  path: (): string => "promotion-banner/setting/"
} satisfies Endpoint

/** commerce · GET */
export const getVaildItems = {
  board: 'commerce',
  name: 'getVaildItems',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "incentive_fund/activity_valid_item/"+encodeURIComponent(e)
} satisfies Endpoint

/** commerce · GET */
export const gotModuleActivity = {
  board: 'commerce',
  name: 'gotModuleActivity',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "activities/pe-review-activities/"+encodeURIComponent(e)+"/modules/"+encodeURIComponent(t)+"/items/"
} satisfies Endpoint

/** commerce · POST */
export const handleDeleteGood = {
  board: 'commerce',
  name: 'handleDeleteGood',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/delete_goods/"
} satisfies Endpoint

/** commerce · ? */
export const handleGood = {
  board: 'commerce',
  name: 'handleGood',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg | undefined): string => "goods/multi/"+encodeURIComponent(e)+"/"+(t?encodeURIComponent(t):"")
} satisfies Endpoint

/** commerce · ? */
export const handleGoodByGameType = {
  board: 'commerce',
  name: 'handleGoodByGameType',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg | undefined): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/"+(n?encodeURIComponent(n):"")
} satisfies Endpoint

/** commerce · POST */
export const joinCouponActivity = {
  board: 'commerce',
  name: 'joinCouponActivity',
  method: 'POST',
  methodVerified: true,
  path: (): string => "activities/coupon_activities/join/"
} satisfies Endpoint

/** commerce · POST */
export const joinDiscountActivityItem = {
  board: 'commerce',
  name: 'joinDiscountActivityItem',
  method: 'POST',
  methodVerified: true,
  path: (): string => "activities/discount_activities/join/"
} satisfies Endpoint

/** commerce · ? */
export const joinServerActivity = {
  board: 'commerce',
  name: 'joinServerActivity',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "activities/game_gift_activities/"+encodeURIComponent(e)+"/join/"
} satisfies Endpoint

/** commerce · ? */
export const operateGroup = {
  board: 'commerce',
  name: 'operateGroup',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg | undefined): string => "goods/multi/"+encodeURIComponent(e)+"/groups/"+(t?encodeURIComponent(t):"")
} satisfies Endpoint

/** commerce · ? */
export const operateGroupByGameType = {
  board: 'commerce',
  name: 'operateGroupByGameType',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg | undefined): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/groups/"+(n?encodeURIComponent(n):"")
} satisfies Endpoint

/** commerce · POST */
export const payAuction = {
  board: 'commerce',
  name: 'payAuction',
  method: 'POST',
  methodVerified: true,
  path: (): string => "promotion-banner/pay-auction/"
} satisfies Endpoint

/** commerce · POST */
export const postApplyInvoice = {
  board: 'commerce',
  name: 'postApplyInvoice',
  method: 'POST',
  methodVerified: true,
  path: (): string => "promotion-banner/apply-invoice/"
} satisfies Endpoint

/** commerce · POST */
export const postApplyToAuction = {
  board: 'commerce',
  name: 'postApplyToAuction',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-banner/apply/"+encodeURIComponent(e)+"/to_auction"
} satisfies Endpoint

/** commerce · POST */
export const postAuctionDeposit = {
  board: 'commerce',
  name: 'postAuctionDeposit',
  method: 'POST',
  methodVerified: true,
  path: (): string => "promotion-banner/deposit/"
} satisfies Endpoint

/** commerce · POST */
export const postDepositCreate = {
  board: 'commerce',
  name: 'postDepositCreate',
  method: 'POST',
  methodVerified: true,
  path: (): string => "deposits/create"
} satisfies Endpoint

/** commerce · POST* */
export const postEInvoiceUoload = {
  board: 'commerce',
  name: 'postEInvoiceUoload',
  method: 'POST',
  methodVerified: false,
  path: (): string => "incomes/update_invoice"
} satisfies Endpoint

/** commerce · POST/PUT* */
export const postGoods = {
  board: 'commerce',
  name: 'postGoods',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg | undefined): string => "goods/multi/"+encodeURIComponent(e)+(t?"/gid/"+encodeURIComponent(t):"/")
} satisfies Endpoint

/** commerce · POST* */
export const postGoodsByGameType = {
  board: 'commerce',
  name: 'postGoodsByGameType',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg | undefined): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+(n?"/gid/"+encodeURIComponent(n):"/")
} satisfies Endpoint

/** commerce · POST* */
export const postGoodsList = {
  board: 'commerce',
  name: 'postGoodsList',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "goods/multi/"+encodeURIComponent(e)+"/show-window/"+encodeURIComponent(t)
} satisfies Endpoint

/** commerce · POST* */
export const postGoodsListByGameType = {
  board: 'commerce',
  name: 'postGoodsListByGameType',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/show-window/"+encodeURIComponent(n)
} satisfies Endpoint

/** commerce · POST */
export const postHotItemApply = {
  board: 'commerce',
  name: 'postHotItemApply',
  method: 'POST',
  methodVerified: true,
  path: (): string => "promotion-banner/hot_item/apply"
} satisfies Endpoint

/** commerce · POST* */
export const postRecharge = {
  board: 'commerce',
  name: 'postRecharge',
  method: 'POST',
  methodVerified: false,
  path: (): string => "bills/create"
} satisfies Endpoint

/** commerce · POST */
export const postUseCoupon = {
  board: 'commerce',
  name: 'postUseCoupon',
  method: 'POST',
  methodVerified: true,
  path: (): string => "promotion-coupon/use_promotion_coupons/"
} satisfies Endpoint

/** commerce · GET */
export const promotionCanApply = {
  board: 'commerce',
  name: 'promotionCanApply',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-banner/"+encodeURIComponent(e)+"/can_apply/"
} satisfies Endpoint

/** commerce · GET */
export const promotionCanAuction = {
  board: 'commerce',
  name: 'promotionCanAuction',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-banner/"+encodeURIComponent(e)+"/can_auction/"
} satisfies Endpoint

/** commerce · POST */
export const promotionPositionApply = {
  board: 'commerce',
  name: 'promotionPositionApply',
  method: 'POST',
  methodVerified: true,
  path: (): string => "promotion-banner/apply/"
} satisfies Endpoint

/** commerce · GET */
export const promotionPositionDetail = {
  board: 'commerce',
  name: 'promotionPositionDetail',
  method: 'GET',
  methodVerified: true,
  path: (): string => "promotion-banner/applications/"
} satisfies Endpoint

/** commerce · PUT* */
export const putIncomesAppeal = {
  board: 'commerce',
  name: 'putIncomesAppeal',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "incomes/"+encodeURIComponent(e)+"/appeal"
} satisfies Endpoint

/** commerce · PUT* */
export const putIncomesApply = {
  board: 'commerce',
  name: 'putIncomesApply',
  method: 'PUT',
  methodVerified: false,
  path: (): string => "incomes/apply"
} satisfies Endpoint

/** commerce · PUT* */
export const putIncomesExpress = {
  board: 'commerce',
  name: 'putIncomesExpress',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "incomes/"+encodeURIComponent(e)+"/upload_express_id"
} satisfies Endpoint

/** commerce · POST */
export const refundDeposit = {
  board: 'commerce',
  name: 'refundDeposit',
  method: 'POST',
  methodVerified: true,
  path: (): string => "promotion-banner/refund-deposit/"
} satisfies Endpoint

/** commerce · POST */
export const sendBatchGiftPayCode = {
  board: 'commerce',
  name: 'sendBatchGiftPayCode',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "batch-gift/orders/"+encodeURIComponent(e)+"/send-code"
} satisfies Endpoint

/** commerce · POST */
export const signUpActivity = {
  board: 'commerce',
  name: 'signUpActivity',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "incentive_fund/sign_up_activity/"+encodeURIComponent(e)
} satisfies Endpoint

/** commerce · ? */
export const sortGroup = {
  board: 'commerce',
  name: 'sortGroup',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "goods/multi/"+encodeURIComponent(e)+"/groups/"
} satisfies Endpoint

/** commerce · ? */
export const sortGroupByGameType = {
  board: 'commerce',
  name: 'sortGroupByGameType',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "goods/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/groups/"
} satisfies Endpoint

/** commerce · POST */
export const submitActivityItem = {
  board: 'commerce',
  name: 'submitActivityItem',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "incentive_fund/submit_activity_item/"+encodeURIComponent(e)
} satisfies Endpoint

/** commerce · PUT */
export const updateApplyRecord = {
  board: 'commerce',
  name: 'updateApplyRecord',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-banner/apply/modify/"+encodeURIComponent(e)
} satisfies Endpoint

/** commerce · PUT */
export const updateHotItemApply = {
  board: 'commerce',
  name: 'updateHotItemApply',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "promotion-banner/hot_item/apply/modify/"+encodeURIComponent(e)
} satisfies Endpoint

/** commerce · ? */
export const updateServerActivity = {
  board: 'commerce',
  name: 'updateServerActivity',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "activities/game_gift_activities/"+encodeURIComponent(e)+"/applies/"+encodeURIComponent(t)+"/update"
} satisfies Endpoint

/** content · POST */
export const addContentItem = {
  board: 'content',
  name: 'addContentItem',
  method: 'POST',
  methodVerified: true,
  path: (): string => "resource/component/upload"
} satisfies Endpoint

/** content · POST */
export const addRelate = {
  board: 'content',
  name: 'addRelate',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "collection/"+encodeURIComponent(e)+"/add_relate"
} satisfies Endpoint

/** content · ? */
export const applyUrgent = {
  board: 'content',
  name: 'applyUrgent',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/urgent-admin"
} satisfies Endpoint

/** content · PUT */
export const cancelRelate = {
  board: 'content',
  name: 'cancelRelate',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "collection/"+encodeURIComponent(e)+"/cancel_relate"
} satisfies Endpoint

/** content · PUT* */
export const changeCombineStatus = {
  board: 'content',
  name: 'changeCombineStatus',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "resource/combine/pack/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · PUT* */
export const changeContentStatus = {
  board: 'content',
  name: 'changeContentStatus',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "resource/component/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · PUT */
export const changeItemStatus = {
  board: 'content',
  name: 'changeItemStatus',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/"+encodeURIComponent(n)
} satisfies Endpoint

/** content · PUT* */
export const changeSuitStatus = {
  board: 'content',
  name: 'changeSuitStatus',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/persona-suit/pe/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · PUT */
export const commentReply = {
  board: 'content',
  name: 'commentReply',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "/items/comment/pe/"+encodeURIComponent(e)+"/reply"
} satisfies Endpoint

/** content · POST */
export const createCombine = {
  board: 'content',
  name: 'createCombine',
  method: 'POST',
  methodVerified: true,
  path: (): string => "resource/combine/pack/create"
} satisfies Endpoint

/** content · POST */
export const deleteCollection = {
  board: 'content',
  name: 'deleteCollection',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "collection/"+encodeURIComponent(e)+"/delete"
} satisfies Endpoint

/** content · DELETE* */
export const deleteItem = {
  board: 'content',
  name: 'deleteItem',
  method: 'DELETE',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · PUT */
export const feedbackReply = {
  board: 'content',
  name: 'feedbackReply',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "items/feedback/pe/"+encodeURIComponent(e)+"/reply"
} satisfies Endpoint

/** content · GET* */
export const getAchievementPermission = {
  board: 'content',
  name: 'getAchievementPermission',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/achievement_permit/ "
} satisfies Endpoint

/** content · GET* */
export const getAdvDailyLimit = {
  board: 'content',
  name: 'getAdvDailyLimit',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/item-advertisement/pe/daily-limit"
} satisfies Endpoint

/** content · GET */
export const getApplyContent = {
  board: 'content',
  name: 'getApplyContent',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"
} satisfies Endpoint

/** content · GET */
export const getCategory = {
  board: 'content',
  name: 'getCategory',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · GET* */
export const getCollectionDetail = {
  board: 'content',
  name: 'getCollectionDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "collection/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · GET* */
export const getCollectionList = {
  board: 'content',
  name: 'getCollectionList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "collection"
} satisfies Endpoint

/** content · GET* */
export const getCollectionRelateList = {
  board: 'content',
  name: 'getCollectionRelateList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "items/categories/pe/collection/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · GET* */
export const getCollectionSwith = {
  board: 'content',
  name: 'getCollectionSwith',
  method: 'GET',
  methodVerified: false,
  path: (): string => "pe_collection_switch"
} satisfies Endpoint

/** content · GET* */
export const getCombineDetail = {
  board: 'content',
  name: 'getCombineDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "resource/combine/pack/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · GET* */
export const getCombineList = {
  board: 'content',
  name: 'getCombineList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "resource/combine/pack/"
} satisfies Endpoint

/** content · GET* */
export const getComboFeedback = {
  board: 'content',
  name: 'getComboFeedback',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "resource/combine/pack/"+encodeURIComponent(e)+"/feedback"
} satisfies Endpoint

/** content · GET* */
export const getCommentsList = {
  board: 'content',
  name: 'getCommentsList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/comment/pe/"
} satisfies Endpoint

/** content · GET* */
export const getCommercialList = {
  board: 'content',
  name: 'getCommercialList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/"+encodeURIComponent(n)+"/"
} satisfies Endpoint

/** content · GET* */
export const getContentDetail = {
  board: 'content',
  name: 'getContentDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "resource/component/"+encodeURIComponent(e)+"/detail"
} satisfies Endpoint

/** content · GET* */
export const getContentList = {
  board: 'content',
  name: 'getContentList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "resource/component/get_list"
} satisfies Endpoint

/** content · GET* */
export const getCraftsAvailableSubjects = {
  board: 'content',
  name: 'getCraftsAvailableSubjects',
  method: 'GET',
  methodVerified: false,
  path: (): string => "crafts/available_subjects/"
} satisfies Endpoint

/** content · GET* */
export const getCraftsPlans = {
  board: 'content',
  name: 'getCraftsPlans',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "crafts/plans/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · GET* */
export const getCraftsPlansList = {
  board: 'content',
  name: 'getCraftsPlansList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "crafts/plans/"
} satisfies Endpoint

/** content · GET* */
export const getCurrentSubject = {
  board: 'content',
  name: 'getCurrentSubject',
  method: 'GET',
  methodVerified: false,
  path: (): string => "crafts/current_subject"
} satisfies Endpoint

/** content · GET* */
export const getFeedbackList = {
  board: 'content',
  name: 'getFeedbackList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/feedback/pe/"
} satisfies Endpoint

/** content · PUT */
export const getFeedbackLogFile = {
  board: 'content',
  name: 'getFeedbackLogFile',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "items/feedback/pe/"+encodeURIComponent(e)+"/log_file_download"
} satisfies Endpoint

/** content · GET* */
export const getFeedbacks = {
  board: 'content',
  name: 'getFeedbacks',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/feedbacks/"
} satisfies Endpoint

/** content · GET* */
export const getGlobalPermission = {
  board: 'content',
  name: 'getGlobalPermission',
  method: 'GET',
  methodVerified: false,
  path: (): string => "/items/global_developer_configs"
} satisfies Endpoint

/** content · GET* */
export const getIncomesList = {
  board: 'content',
  name: 'getIncomesList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/incomes/"
} satisfies Endpoint

/** content · GET* */
export const getIPInfo = {
  board: 'content',
  name: 'getIPInfo',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/"+encodeURIComponent(t)+"/"+encodeURIComponent(e)+"/ip_info"
} satisfies Endpoint

/** content · GET* */
export const getItemGuide = {
  board: 'content',
  name: 'getItemGuide',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/guide/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · GET* */
export const getJavaPermission = {
  board: 'content',
  name: 'getJavaPermission',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/java_permit/"
} satisfies Endpoint

/** content · GET* */
export const getLobbyIncomesList = {
  board: 'content',
  name: 'getLobbyIncomesList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/pe/"+encodeURIComponent(t)+"/"+encodeURIComponent(e)+"/"
} satisfies Endpoint

/** content · GET* */
export const getLotteryList = {
  board: 'content',
  name: 'getLotteryList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/pe/lotteries/"
} satisfies Endpoint

/** content · GET */
export const getMcConstants = {
  board: 'content',
  name: 'getMcConstants',
  method: 'GET',
  methodVerified: true,
  path: (): string => "items/mc_consts/"
} satisfies Endpoint

/** content · GET* */
export const getOfficialLinkage = {
  board: 'content',
  name: 'getOfficialLinkage',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/categories/pe/get_joint_activity"
} satisfies Endpoint

/** content · GET* */
export const getOrderDetail = {
  board: 'content',
  name: 'getOrderDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/get_order/"+encodeURIComponent(n)+"/"
} satisfies Endpoint

/** content · GET* */
export const getPersonaList = {
  board: 'content',
  name: 'getPersonaList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/persona-suit/pe/"
} satisfies Endpoint

/** content · GET* */
export const getPersonaSuit = {
  board: 'content',
  name: 'getPersonaSuit',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "items/persona-suit/pe/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · GET* */
export const getPETagList = {
  board: 'content',
  name: 'getPETagList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "item-tag/"
} satisfies Endpoint

/** content · GET* */
export const getPremiumApplication = {
  board: 'content',
  name: 'getPremiumApplication',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/premium_application/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · GET* */
export const getQueueLength = {
  board: 'content',
  name: 'getQueueLength',
  method: 'GET',
  methodVerified: false,
  path: (): string => "items/machine_check_queue_length/"
} satisfies Endpoint

/** content · GET* */
export const getRequirements = {
  board: 'content',
  name: 'getRequirements',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/requirements"
} satisfies Endpoint

/** content · GET* */
export const getReviewFeedback = {
  board: 'content',
  name: 'getReviewFeedback',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/feedback"
} satisfies Endpoint

/** content · GET* */
export const getSignByGameType = {
  board: 'content',
  name: 'getSignByGameType',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/get_sign"
} satisfies Endpoint

/** content · GET */
export const getSubmissionQuota = {
  board: 'content',
  name: 'getSubmissionQuota',
  method: 'GET',
  methodVerified: true,
  path: (): string => "items/submission-quota"
} satisfies Endpoint

/** content · GET* */
export const getTableList = {
  board: 'content',
  name: 'getTableList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"
} satisfies Endpoint

/** content · GET */
export const getTutorial = {
  board: 'content',
  name: 'getTutorial',
  method: 'GET',
  methodVerified: true,
  path: (): string => "items/tutorial/"
} satisfies Endpoint

/** content · POST */
export const itemPerfReviewPassApply = {
  board: 'content',
  name: 'itemPerfReviewPassApply',
  method: 'POST',
  methodVerified: true,
  path: (): string => "items/apply-exempt-perf-review"
} satisfies Endpoint

/** content · ? */
export const itemPerfServiceApply = {
  board: 'content',
  name: 'itemPerfServiceApply',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/performance_service/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · PUT */
export const operateCollection = {
  board: 'content',
  name: 'operateCollection',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "collection/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · ? */
export const operateCollectionComp = {
  board: 'content',
  name: 'operateCollectionComp',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "collection/"+encodeURIComponent(e)+"/op_item/"+encodeURIComponent(t)+"/"+encodeURIComponent(n)
} satisfies Endpoint

/** content · POST* */
export const postCandidates = {
  board: 'content',
  name: 'postCandidates',
  method: 'POST',
  methodVerified: false,
  path: (): string => "items/persona-suit/pe/candidates"
} satisfies Endpoint

/** content · POST */
export const postCategory = {
  board: 'content',
  name: 'postCategory',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg, t: PathArg | undefined): string => "items/categories/"+encodeURIComponent(e)+"/"+(t?encodeURIComponent(t)+"/update":"upload")
} satisfies Endpoint

/** content · POST* */
export const postCollectionCreate = {
  board: 'content',
  name: 'postCollectionCreate',
  method: 'POST',
  methodVerified: false,
  path: (): string => "collection/create"
} satisfies Endpoint

/** content · POST* */
export const postCommercial = {
  board: 'content',
  name: 'postCommercial',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg, i: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/"+encodeURIComponent(n)+"/"+encodeURIComponent(i)
} satisfies Endpoint

/** content · POST* */
export const postCraftsPlans = {
  board: 'content',
  name: 'postCraftsPlans',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg | undefined): string => "crafts/plans/"+(e?encodeURIComponent(e):"create")
} satisfies Endpoint

/** content · POST */
export const postFlashSaleApply = {
  board: 'content',
  name: 'postFlashSaleApply',
  method: 'POST',
  methodVerified: true,
  path: (): string => "items/apply_flashsale"
} satisfies Endpoint

/** content · POST */
export const postFlashSaleHistory = {
  board: 'content',
  name: 'postFlashSaleHistory',
  method: 'POST',
  methodVerified: true,
  path: (): string => "items/apply_flashsale_history"
} satisfies Endpoint

/** content · POST */
export const postFlashSaleNum = {
  board: 'content',
  name: 'postFlashSaleNum',
  method: 'POST',
  methodVerified: true,
  path: (): string => "items/apply_flashsale_num"
} satisfies Endpoint

/** content · POST* */
export const postItemCopy = {
  board: 'content',
  name: 'postItemCopy',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "/items/categories/"+encodeURIComponent(e)+"/copy"
} satisfies Endpoint

/** content · POST* */
export const postItemGuide = {
  board: 'content',
  name: 'postItemGuide',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/guide/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · POST* */
export const postItemPrice = {
  board: 'content',
  name: 'postItemPrice',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/change_price"
} satisfies Endpoint

/** content · POST* */
export const postlobbyConfig = {
  board: 'content',
  name: 'postlobbyConfig',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "items/categories/pe/"+encodeURIComponent(e)+"/lobby_set_op_config"
} satisfies Endpoint

/** content · POST* */
export const postPersonaSuit = {
  board: 'content',
  name: 'postPersonaSuit',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg | undefined): string => "items/persona-suit/pe/"+(e?encodeURIComponent(e)+"/update":"upload")
} satisfies Endpoint

/** content · POST* */
export const postPlayPlanByIds = {
  board: 'content',
  name: 'postPlayPlanByIds',
  method: 'POST',
  methodVerified: false,
  path: (): string => "items/batch-add-play-plan/"
} satisfies Endpoint

/** content · POST* */
export const postStorageKey = {
  board: 'content',
  name: 'postStorageKey',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/pe/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/lobby_op_sort_key"
} satisfies Endpoint

/** content · POST */
export const putCombineToUnion = {
  board: 'content',
  name: 'putCombineToUnion',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "resource/combine/pack/trans_union_pack/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · PUT* */
export const putComboExemptReview = {
  board: 'content',
  name: 'putComboExemptReview',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "resource/combine/pack/"+encodeURIComponent(e)+"/exempt_review"
} satisfies Endpoint

/** content · PUT* */
export const putCraftsPlansReview = {
  board: 'content',
  name: 'putCraftsPlansReview',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "crafts/plans/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · PUT* */
export const putExemptReview = {
  board: 'content',
  name: 'putExemptReview',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(t)+"/"+encodeURIComponent(e)+"/exempt_review"
} satisfies Endpoint

/** content · PUT* */
export const putMulti = {
  board: 'content',
  name: 'putMulti',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/multi/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · PUT* */
export const putMultiSwitch = {
  board: 'content',
  name: 'putMultiSwitch',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/switch"
} satisfies Endpoint

/** content · POST */
export const putOwnerUnion = {
  board: 'content',
  name: 'putOwnerUnion',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "resource/combine/pack/union_owner/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · POST */
export const putPartnerUnion = {
  board: 'content',
  name: 'putPartnerUnion',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "resource/combine/pack/union_partner/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · POST */
export const putRefreshUnionToken = {
  board: 'content',
  name: 'putRefreshUnionToken',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "resource/combine/pack/refresh_union_pack_token/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · PUT* */
export const putServerKey = {
  board: 'content',
  name: 'putServerKey',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "items/categories/pe_multi/"+encodeURIComponent(e)+"/update_public_key"
} satisfies Endpoint

/** content · ? */
export const resetSignByGameType = {
  board: 'content',
  name: 'resetSignByGameType',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/reset_sign"
} satisfies Endpoint

/** content · ? */
export const searchSuitSubs = {
  board: 'content',
  name: 'searchSuitSubs',
  method: null,
  methodVerified: false,
  path: (): string => "items/categories/pe/search-by-ids"
} satisfies Endpoint

/** content · ? */
export const submitPremiumApplication = {
  board: 'content',
  name: 'submitPremiumApplication',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/premium_application/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · POST */
export const updateCollectionCreate = {
  board: 'content',
  name: 'updateCollectionCreate',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg): string => "collection/"+encodeURIComponent(e)+"/update"
} satisfies Endpoint

/** content · PUT */
export const updateCombine = {
  board: 'content',
  name: 'updateCombine',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "resource/combine/pack/"+encodeURIComponent(e)+"/update"
} satisfies Endpoint

/** content · PUT */
export const updateContentItem = {
  board: 'content',
  name: 'updateContentItem',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "resource/component/"+encodeURIComponent(e)+"/update"
} satisfies Endpoint

/** content · ? */
export const updatePremiumApplication = {
  board: 'content',
  name: 'updatePremiumApplication',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/premium_application/"+encodeURIComponent(t)
} satisfies Endpoint

/** content · ? */
export const updatePublicKey = {
  board: 'content',
  name: 'updatePublicKey',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "items/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/update_public_key"
} satisfies Endpoint

/** files · POST（上传目标） */
export const getFilepick = {
  board: 'files',
  name: 'getFilepick',
  method: 'POST',
  methodVerified: true,
  path: (e: PathArg | undefined): string => e ? "https://pfp.ps.netease.com/x19s/file/new/" : "//fp.ps.netease.com/x19/file/new/"
} satisfies Endpoint

/** files · GET* */
export const getFilepickToken = {
  board: 'files',
  name: 'getFilepickToken',
  method: 'GET',
  methodVerified: false,
  path: (): string => "filepicker/tmp_file_token"
} satisfies Endpoint

/** files · GET（store 调用） */
export const getFpToken = {
  board: 'files',
  name: 'getFpToken',
  method: 'GET',
  methodVerified: true,
  path: (): string => "filepicker/file_token"
} satisfies Endpoint

/** files · GET* */
export const getPrivate = {
  board: 'files',
  name: 'getPrivate',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "filepicker/secure-link?link="+encodeURIComponent(e)
} satisfies Endpoint

/** files · GET* */
export const getWikiMod = {
  board: 'files',
  name: 'getWikiMod',
  method: 'GET',
  methodVerified: false,
  path: (): string => "https://api.mcmod.cn/netease/json/mod/getModAdvanced/"
} satisfies Endpoint

/** hosting · ? */
export const addServerIp = {
  board: 'hosting',
  name: 'addServerIp',
  method: null,
  methodVerified: false,
  path: (): string => "server_white_list/add_white_list"
} satisfies Endpoint

/** hosting · ? */
export const applyConsole = {
  board: 'hosting',
  name: 'applyConsole',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "dbs/"+encodeURIComponent(e)+"/apply_console"
} satisfies Endpoint

/** hosting · PUT* */
export const changePeApplicationStatus = {
  board: 'hosting',
  name: 'changePeApplicationStatus',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "applications/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** hosting · POST* */
export const copyToWorlds = {
  board: 'hosting',
  name: 'copyToWorlds',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/cross-world-copy/"+encodeURIComponent(t)
} satisfies Endpoint

/** hosting · DELETE* */
export const deleteApply = {
  board: 'hosting',
  name: 'deleteApply',
  method: 'DELETE',
  methodVerified: false,
  path: (e: PathArg): string => "machine/delete_machine_apply/"+encodeURIComponent(e)+"/"
} satisfies Endpoint

/** hosting · DELETE* */
export const deleteWorld = {
  board: 'hosting',
  name: 'deleteWorld',
  method: 'DELETE',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)
} satisfies Endpoint

/** hosting · DELETE* */
export const deleteWorldGroup = {
  board: 'hosting',
  name: 'deleteWorldGroup',
  method: 'DELETE',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "/servers/"+encodeURIComponent(e)+"/groups/"+encodeURIComponent(t)
} satisfies Endpoint

/** hosting · GET* */
export const getApply = {
  board: 'hosting',
  name: 'getApply',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "machine/categories/"+encodeURIComponent(e)+"/get_machine_apply/"+encodeURIComponent(t)+"/"
} satisfies Endpoint

/** hosting · GET* */
export const getAuthInfo = {
  board: 'hosting',
  name: 'getAuthInfo',
  method: 'GET',
  methodVerified: false,
  path: (): string => "servers/auth_info"
} satisfies Endpoint

/** hosting · GET* */
export const getCloudServerSpecs = {
  board: 'hosting',
  name: 'getCloudServerSpecs',
  method: 'GET',
  methodVerified: false,
  path: (): string => "machine/cloud_server_specs"
} satisfies Endpoint

/** hosting · GET* */
export const getCommands = {
  board: 'hosting',
  name: 'getCommands',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/console/commands/"
} satisfies Endpoint

/** hosting · GET* */
export const getConsole = {
  board: 'hosting',
  name: 'getConsole',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/console"
} satisfies Endpoint

/** hosting · GET* */
export const getConsoleUrl = {
  board: 'hosting',
  name: 'getConsoleUrl',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "dbs/"+encodeURIComponent(e)+"/navicat-tunnel-url"
} satisfies Endpoint

/** hosting · GET* */
export const getDbTable = {
  board: 'hosting',
  name: 'getDbTable',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "dbs/"+encodeURIComponent(e)+"/databases/"+encodeURIComponent(t)+"/tables/"+encodeURIComponent(n)
} satisfies Endpoint

/** hosting · GET* */
export const getDeleteWorldAuthcode = {
  board: 'hosting',
  name: 'getDeleteWorldAuthcode',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/delete-authcode"
} satisfies Endpoint

/** hosting · GET* */
export const getDownloadKey = {
  board: 'hosting',
  name: 'getDownloadKey',
  method: 'GET',
  methodVerified: false,
  path: (): string => "servers/download_key"
} satisfies Endpoint

/** hosting · GET* */
export const getLocalIp = {
  board: 'hosting',
  name: 'getLocalIp',
  method: 'GET',
  methodVerified: false,
  path: (): string => "server_white_list/get_ip_info"
} satisfies Endpoint

/** hosting · GET* */
export const getMachineConfig = {
  board: 'hosting',
  name: 'getMachineConfig',
  method: 'GET',
  methodVerified: false,
  path: (): string => "machine/rental_config"
} satisfies Endpoint

/** hosting · GET* */
export const getMainWorld = {
  board: 'hosting',
  name: 'getMainWorld',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/main-world"
} satisfies Endpoint

/** hosting · GET* */
export const getMenus = {
  board: 'hosting',
  name: 'getMenus',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/menu"
} satisfies Endpoint

/** hosting · GET* */
export const getMiniMachine = {
  board: 'hosting',
  name: 'getMiniMachine',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "applications/categories/get_mini_machine/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · GET* */
export const getPeServerApplications = {
  board: 'hosting',
  name: 'getPeServerApplications',
  method: 'GET',
  methodVerified: false,
  path: (): string => "applications/"
} satisfies Endpoint

/** hosting · GET* */
export const getPeServerApplicationServerInfo = {
  board: 'hosting',
  name: 'getPeServerApplicationServerInfo',
  method: 'GET',
  methodVerified: false,
  path: (): string => "applications/server_info"
} satisfies Endpoint

/** hosting · GET* */
export const getPublicKey = {
  board: 'hosting',
  name: 'getPublicKey',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "machine/categories/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)+"/public_key"
} satisfies Endpoint

/** hosting · GET* */
export const getServerDetail = {
  board: 'hosting',
  name: 'getServerDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "machine/categories/"+encodeURIComponent(e)+"/get_machine_info/"+encodeURIComponent(t)
} satisfies Endpoint

/** hosting · GET* */
export const getServeRentList = {
  board: 'hosting',
  name: 'getServeRentList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "machine/rental_machine_order/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · GET* */
export const getServerIpList = {
  board: 'hosting',
  name: 'getServerIpList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "server_white_list/get_white_list"
} satisfies Endpoint

/** hosting · GET* */
export const getServers = {
  board: 'hosting',
  name: 'getServers',
  method: 'GET',
  methodVerified: false,
  path: (): string => "servers/"
} satisfies Endpoint

/** hosting · GET* */
export const getServersChargeInfo = {
  board: 'hosting',
  name: 'getServersChargeInfo',
  method: 'GET',
  methodVerified: false,
  path: (): string => "servers/charge_info"
} satisfies Endpoint

/** hosting · GET* */
export const getServersResources = {
  board: 'hosting',
  name: 'getServersResources',
  method: 'GET',
  methodVerified: false,
  path: (): string => "servers/resources/"
} satisfies Endpoint

/** hosting · GET* */
export const getServerUsage = {
  board: 'hosting',
  name: 'getServerUsage',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "machine/categories/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · GET* */
export const getServerUseData = {
  board: 'hosting',
  name: 'getServerUseData',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "machine/categories/"+encodeURIComponent(e)+"/get_usage"
} satisfies Endpoint

/** hosting · GET* */
export const getWorlds = {
  board: 'hosting',
  name: 'getWorlds',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"
} satisfies Endpoint

/** hosting · ? */
export const netServerReviewDateInfo = {
  board: 'hosting',
  name: 'netServerReviewDateInfo',
  method: null,
  methodVerified: false,
  path: (): string => "applications/review_date_info"
} satisfies Endpoint

/** hosting · POST* */
export const postApplyMachine = {
  board: 'hosting',
  name: 'postApplyMachine',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "machine/categories/"+encodeURIComponent(e)+"/apply_machine/"+encodeURIComponent(t)
} satisfies Endpoint

/** hosting · POST* */
export const postChangePCApplications = {
  board: 'hosting',
  name: 'postChangePCApplications',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "applications/pc/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · POST* */
export const postChangeThirdPartyApplications = {
  board: 'hosting',
  name: 'postChangeThirdPartyApplications',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "applications/third-party/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · POST* */
export const postCloneWorld = {
  board: 'hosting',
  name: 'postCloneWorld',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/clone"
} satisfies Endpoint

/** hosting · POST* */
export const postConsole = {
  board: 'hosting',
  name: 'postConsole',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/console"
} satisfies Endpoint

/** hosting · POST* */
export const postCreateApplications = {
  board: 'hosting',
  name: 'postCreateApplications',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "applications/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · POST* */
export const postCreatePCApplications = {
  board: 'hosting',
  name: 'postCreatePCApplications',
  method: 'POST',
  methodVerified: false,
  path: (): string => "applications/create-pc"
} satisfies Endpoint

/** hosting · POST* */
export const postCreatThirdPartyApplications = {
  board: 'hosting',
  name: 'postCreatThirdPartyApplications',
  method: 'POST',
  methodVerified: false,
  path: (): string => "applications/create-third-party"
} satisfies Endpoint

/** hosting · POST* */
export const postMachineRefund = {
  board: 'hosting',
  name: 'postMachineRefund',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "machine/refund_rental_machine/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · POST* */
export const postMachineRent = {
  board: 'hosting',
  name: 'postMachineRent',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "machine/rental_bill/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · POST* */
export const postMachineRentDefer = {
  board: 'hosting',
  name: 'postMachineRentDefer',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "/machine/renewal_rental_machine/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · POST* */
export const postPeApplication = {
  board: 'hosting',
  name: 'postPeApplication',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "applications/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · POST* */
export const postScheduledJobs = {
  board: 'hosting',
  name: 'postScheduledJobs',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/scheduled-jobs/"
} satisfies Endpoint

/** hosting · POST* */
export const postServersCreate = {
  board: 'hosting',
  name: 'postServersCreate',
  method: 'POST',
  methodVerified: false,
  path: (): string => "servers/create"
} satisfies Endpoint

/** hosting · POST* */
export const postSubsession = {
  board: 'hosting',
  name: 'postSubsession',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/subsession"
} satisfies Endpoint

/** hosting · POST* */
export const postWorld = {
  board: 'hosting',
  name: 'postWorld',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"
} satisfies Endpoint

/** hosting · POST* */
export const postWorldGroup = {
  board: 'hosting',
  name: 'postWorldGroup',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg): string => "/servers/"+encodeURIComponent(e)+"/groups/"
} satisfies Endpoint

/** hosting · PUT* */
export const putAppeal = {
  board: 'hosting',
  name: 'putAppeal',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg, n: PathArg): string => "machine/categories/"+encodeURIComponent(e)+"/machine_argue/"+encodeURIComponent(t)+"/"+encodeURIComponent(n)
} satisfies Endpoint

/** hosting · PUT* */
export const putCancelReturn = {
  board: 'hosting',
  name: 'putCancelReturn',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "machine/categories/delete_recover_machine/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · PUT* */
export const putMainWorld = {
  board: 'hosting',
  name: 'putMainWorld',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/main-world"
} satisfies Endpoint

/** hosting · PUT* */
export const putServer = {
  board: 'hosting',
  name: 'putServer',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/item_id"
} satisfies Endpoint

/** hosting · PUT* */
export const putServersCancel = {
  board: 'hosting',
  name: 'putServersCancel',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)+"/cancel"
} satisfies Endpoint

/** hosting · PUT* */
export const putServersChange = {
  board: 'hosting',
  name: 'putServersChange',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "servers/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · PUT* */
export const putServerstate = {
  board: 'hosting',
  name: 'putServerstate',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/server-state"
} satisfies Endpoint

/** hosting · PUT* */
export const putToReturn = {
  board: 'hosting',
  name: 'putToReturn',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "machine/categories/recover_machine/"+encodeURIComponent(e)
} satisfies Endpoint

/** hosting · PUT* */
export const putWorldAlias = {
  board: 'hosting',
  name: 'putWorldAlias',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/alias"
} satisfies Endpoint

/** hosting · PUT* */
export const putWorldGroup = {
  board: 'hosting',
  name: 'putWorldGroup',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "servers/"+encodeURIComponent(e)+"/world/"+encodeURIComponent(t)+"/group_id"
} satisfies Endpoint

/** hosting · GET */
export const removeServerIp = {
  board: 'hosting',
  name: 'removeServerIp',
  method: 'GET',
  methodVerified: true,
  path: (): string => "server_white_list/remove_white_list"
} satisfies Endpoint

/** identity · POST* */
export const addMember = {
  board: 'identity',
  name: 'addMember',
  method: 'POST',
  methodVerified: false,
  path: (): string => "members/add"
} satisfies Endpoint

/** identity · ? */
export const applyEnterpriseChange = {
  board: 'identity',
  name: 'applyEnterpriseChange',
  method: null,
  methodVerified: false,
  path: (): string => "users/enterprise-change/apply"
} satisfies Endpoint

/** identity · ? */
export const applyIndividualChange = {
  board: 'identity',
  name: 'applyIndividualChange',
  method: null,
  methodVerified: false,
  path: (): string => "users/individual-change/apply"
} satisfies Endpoint

/** identity · ? */
export const AuctionAgreement = {
  board: 'identity',
  name: 'AuctionAgreement',
  method: null,
  methodVerified: false,
  path: (): string => "users/read_agreement"
} satisfies Endpoint

/** identity · ? */
export const cancelEnterpriseChange = {
  board: 'identity',
  name: 'cancelEnterpriseChange',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "users/enterprise-change/apply/"+encodeURIComponent(e)+"/cancel"
} satisfies Endpoint

/** identity · ? */
export const cancelIndividualChange = {
  board: 'identity',
  name: 'cancelIndividualChange',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "users/individual-change/apply/"+encodeURIComponent(e)+"/cancel"
} satisfies Endpoint

/** identity · DELETE* */
export const deleteBindGameAccount = {
  board: 'identity',
  name: 'deleteBindGameAccount',
  method: 'DELETE',
  methodVerified: false,
  path: (): string => "users/unbind"
} satisfies Endpoint

/** identity · DELETE* */
export const deleteMember = {
  board: 'identity',
  name: 'deleteMember',
  method: 'DELETE',
  methodVerified: false,
  path: (e: PathArg): string => "members/"+encodeURIComponent(e)
} satisfies Endpoint

/** identity · ? */
export const downloadEnterpriseChangeTemplate = {
  board: 'identity',
  name: 'downloadEnterpriseChangeTemplate',
  method: null,
  methodVerified: false,
  path: (): string => "users/enterprise-change/template"
} satisfies Endpoint

/** identity · ? */
export const downloadIndividualChangeTemplate = {
  board: 'identity',
  name: 'downloadIndividualChangeTemplate',
  method: null,
  methodVerified: false,
  path: (): string => "users/individual-change/template"
} satisfies Endpoint

/** identity · GET */
export const getAgreement = {
  board: 'identity',
  name: 'getAgreement',
  method: 'GET',
  methodVerified: true,
  path: (): string => "users/agreement"
} satisfies Endpoint

/** identity · GET* */
export const getAuthcode = {
  board: 'identity',
  name: 'getAuthcode',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/register/authcode"
} satisfies Endpoint

/** identity · GET* */
export const getChecknickname = {
  board: 'identity',
  name: 'getChecknickname',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/register/check_nickname"
} satisfies Endpoint

/** identity · GET* */
export const getDownload = {
  board: 'identity',
  name: 'getDownload',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "users/get/download/"+encodeURIComponent(e)
} satisfies Endpoint

/** identity · GET* */
export const getEmailAuthcode = {
  board: 'identity',
  name: 'getEmailAuthcode',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/oversea/send-mail-code"
} satisfies Endpoint

/** identity · GET* */
export const getEnterpriseChangeApply = {
  board: 'identity',
  name: 'getEnterpriseChangeApply',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/enterprise-change/apply/"
} satisfies Endpoint

/** identity · GET* */
export const getIncomeInfo2 = {
  board: 'identity',
  name: 'getIncomeInfo2',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/update-income-info/apply"
} satisfies Endpoint

/** identity · GET* */
export const getIndividualChangeApply = {
  board: 'identity',
  name: 'getIndividualChangeApply',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/individual-change/apply/"
} satisfies Endpoint

/** identity · GET* */
export const getJudgeToken = {
  board: 'identity',
  name: 'getJudgeToken',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/oversea/verify_register_token"
} satisfies Endpoint

/** identity · GET* */
export const getLogoffInfo = {
  board: 'identity',
  name: 'getLogoffInfo',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/logoff_info"
} satisfies Endpoint

/** identity · GET* */
export const getMembers = {
  board: 'identity',
  name: 'getMembers',
  method: 'GET',
  methodVerified: false,
  path: (): string => "members/"
} satisfies Endpoint

/** identity · GET* */
export const getPeVersion = {
  board: 'identity',
  name: 'getPeVersion',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/get/download-version"
} satisfies Endpoint

/** identity · GET* */
export const getPrivateEmailList = {
  board: 'identity',
  name: 'getPrivateEmailList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "private-email/list"
} satisfies Endpoint

/** identity · GET* */
export const getRegisterInfo = {
  board: 'identity',
  name: 'getRegisterInfo',
  method: 'GET',
  methodVerified: false,
  path: (): string => "/users/get-register-info "
} satisfies Endpoint

/** identity · GET* */
export const getUserAuthInfo = {
  board: 'identity',
  name: 'getUserAuthInfo',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/author_info"
} satisfies Endpoint

/** identity · GET */
export const getUserInfo = {
  board: 'identity',
  name: 'getUserInfo',
  method: 'GET',
  methodVerified: true,
  path: (): string => "users/me"
} satisfies Endpoint

/** identity · GET* */
export const getUserLogoffAuthCode = {
  board: 'identity',
  name: 'getUserLogoffAuthCode',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/authcode"
} satisfies Endpoint

/** identity · GET* */
export const getUserTypeApply = {
  board: 'identity',
  name: 'getUserTypeApply',
  method: 'GET',
  methodVerified: false,
  path: (): string => "users/enterprise-apply/user_type_modify"
} satisfies Endpoint

/** identity · POST */
export const postAgreementReaded = {
  board: 'identity',
  name: 'postAgreementReaded',
  method: 'POST',
  methodVerified: true,
  path: (): string => "users/read_agreement"
} satisfies Endpoint

/** identity · POST */
export const postAgreementView = {
  board: 'identity',
  name: 'postAgreementView',
  method: 'POST',
  methodVerified: true,
  path: (): string => "users/view_agreement"
} satisfies Endpoint

/** identity · POST* */
export const postApplyTestMoney = {
  board: 'identity',
  name: 'postApplyTestMoney',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/apply_test_money"
} satisfies Endpoint

/** identity · POST* */
export const postBindGameAccount = {
  board: 'identity',
  name: 'postBindGameAccount',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/bind"
} satisfies Endpoint

/** identity · POST* */
export const postCompanyTax = {
  board: 'identity',
  name: 'postCompanyTax',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/check_company_tax\n      "
} satisfies Endpoint

/** identity · POST* */
export const postEnterpriseApply = {
  board: 'identity',
  name: 'postEnterpriseApply',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/enterprise-apply"
} satisfies Endpoint

/** identity · POST* */
export const postIncomeInfo = {
  board: 'identity',
  name: 'postIncomeInfo',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/update-income-info"
} satisfies Endpoint

/** identity · POST* */
export const postIncomeInfo2 = {
  board: 'identity',
  name: 'postIncomeInfo2',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/update-income-info/apply"
} satisfies Endpoint

/** identity · POST* */
export const postPrepareAuth = {
  board: 'identity',
  name: 'postPrepareAuth',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/register-detail"
} satisfies Endpoint

/** identity · POST* */
export const postPrepareUpAuth = {
  board: 'identity',
  name: 'postPrepareUpAuth',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/uploader/register-detail"
} satisfies Endpoint

/** identity · POST* */
export const postPrivateEmailBind = {
  board: 'identity',
  name: 'postPrivateEmailBind',
  method: 'POST',
  methodVerified: false,
  path: (): string => "private-email/bind"
} satisfies Endpoint

/** identity · POST* */
export const postPrivateEmailSendVerifyCode = {
  board: 'identity',
  name: 'postPrivateEmailSendVerifyCode',
  method: 'POST',
  methodVerified: false,
  path: (): string => "private-email/send-verify-code"
} satisfies Endpoint

/** identity · POST* */
export const postPrivateEmailUnbind = {
  board: 'identity',
  name: 'postPrivateEmailUnbind',
  method: 'POST',
  methodVerified: false,
  path: (): string => "private-email/unbind"
} satisfies Endpoint

/** identity · POST* */
export const postRegister = {
  board: 'identity',
  name: 'postRegister',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/pre-register"
} satisfies Endpoint

/** identity · POST* */
export const postRegisterOversea = {
  board: 'identity',
  name: 'postRegisterOversea',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/oversea/register"
} satisfies Endpoint

/** identity · POST* */
export const postReRegister = {
  board: 'identity',
  name: 'postReRegister',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/re-register"
} satisfies Endpoint

/** identity · POST* */
export const postReRegisterOversea = {
  board: 'identity',
  name: 'postReRegisterOversea',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/oversea/modify-info"
} satisfies Endpoint

/** identity · POST* */
export const postSubAccountAuthInfo = {
  board: 'identity',
  name: 'postSubAccountAuthInfo',
  method: 'POST',
  methodVerified: false,
  path: (): string => "members/real_name_info_auth"
} satisfies Endpoint

/** identity · POST* */
export const postUpdateAuthorInfo = {
  board: 'identity',
  name: 'postUpdateAuthorInfo',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/update_author_info"
} satisfies Endpoint

/** identity · POST* */
export const postUpdateCdkCode = {
  board: 'identity',
  name: 'postUpdateCdkCode',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/uploader/set_cdk_code"
} satisfies Endpoint

/** identity · POST* */
export const postUpdateMobile = {
  board: 'identity',
  name: 'postUpdateMobile',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/update_mobile"
} satisfies Endpoint

/** identity · POST* */
export const postUpdateQQ = {
  board: 'identity',
  name: 'postUpdateQQ',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/update_qq"
} satisfies Endpoint

/** identity · POST* */
export const postUpdateUserInfo = {
  board: 'identity',
  name: 'postUpdateUserInfo',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/update_info"
} satisfies Endpoint

/** identity · POST* */
export const postUploaderRegister = {
  board: 'identity',
  name: 'postUploaderRegister',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/uploader/pre-register"
} satisfies Endpoint

/** identity · POST* */
export const postUploaderReRegister = {
  board: 'identity',
  name: 'postUploaderReRegister',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/uploader/re-register"
} satisfies Endpoint

/** identity · POST* */
export const postUserLogin = {
  board: 'identity',
  name: 'postUserLogin',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/login"
} satisfies Endpoint

/** identity · POST* */
export const postUserLoginOversea = {
  board: 'identity',
  name: 'postUserLoginOversea',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/oversea/login_check"
} satisfies Endpoint

/** identity · POST* */
export const postUserLogoff = {
  board: 'identity',
  name: 'postUserLogoff',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/logoff"
} satisfies Endpoint

/** identity · POST* */
export const postUserLogoffValidation = {
  board: 'identity',
  name: 'postUserLogoffValidation',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/logoff/validation"
} satisfies Endpoint

/** identity · POST* */
export const postUserLogout = {
  board: 'identity',
  name: 'postUserLogout',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/logout"
} satisfies Endpoint

/** identity · POST* */
export const postUserTypeApply = {
  board: 'identity',
  name: 'postUserTypeApply',
  method: 'POST',
  methodVerified: false,
  path: (): string => "users/enterprise-apply/user_type_modify"
} satisfies Endpoint

/** identity · PUT* */
export const putSubAccountAuth = {
  board: 'identity',
  name: 'putSubAccountAuth',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "members/"+encodeURIComponent(e)+"/auth_apply"
} satisfies Endpoint

/** identity · PUT* */
export const putSubAuthCode = {
  board: 'identity',
  name: 'putSubAuthCode',
  method: 'PUT',
  methodVerified: false,
  path: (): string => "members/send_auth_code"
} satisfies Endpoint

/** identity · PUT* */
export const putUserType = {
  board: 'identity',
  name: 'putUserType',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "users/enterprise-apply/user_type_modify/"+encodeURIComponent(e)+"/cancel"
} satisfies Endpoint

/** identity · PUT* */
export const putWithholdAuthFile = {
  board: 'identity',
  name: 'putWithholdAuthFile',
  method: 'PUT',
  methodVerified: false,
  path: (): string => "users/update_withhold_authorization"
} satisfies Endpoint

/** identity · POST* */
export const searchMembers = {
  board: 'identity',
  name: 'searchMembers',
  method: 'POST',
  methodVerified: false,
  path: (): string => "members/search"
} satisfies Endpoint

/** identity · PUT */
export const setBetaLoginPermission = {
  board: 'identity',
  name: 'setBetaLoginPermission',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "members/"+encodeURIComponent(e)+"/set_beta_login_permission"
} satisfies Endpoint

/** identity · POST */
export const setCoreSwitch = {
  board: 'identity',
  name: 'setCoreSwitch',
  method: 'POST',
  methodVerified: true,
  path: (): string => "users/self_core_developer"
} satisfies Endpoint

/** identity · PUT */
export const setMemberPermission = {
  board: 'identity',
  name: 'setMemberPermission',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "members/"+encodeURIComponent(e)+"/set_permission"
} satisfies Endpoint

/** identity · PUT */
export const setMemberRole = {
  board: 'identity',
  name: 'setMemberRole',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg, t: PathArg): string => "members/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** jobs · ? */
export const cancelOverseasReview = {
  board: 'jobs',
  name: 'cancelOverseasReview',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/ms_item/"+encodeURIComponent(e)+"/cancel_review"
} satisfies Endpoint

/** jobs · GET* */
export const getAgreements = {
  board: 'jobs',
  name: 'getAgreements',
  method: 'GET',
  methodVerified: false,
  path: (): string => "jobs/job_agreement_list/"
} satisfies Endpoint

/** jobs · GET* */
export const getJobAllCount = {
  board: 'jobs',
  name: 'getJobAllCount',
  method: 'GET',
  methodVerified: false,
  path: (): string => "uploader/job/all_counts"
} satisfies Endpoint

/** jobs · GET* */
export const getJobDetail = {
  board: 'jobs',
  name: 'getJobDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "jobs/"+encodeURIComponent(e)
} satisfies Endpoint

/** jobs · GET* */
export const getJobList = {
  board: 'jobs',
  name: 'getJobList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "jobs/job_list"
} satisfies Endpoint

/** jobs · GET* */
export const getJobWantedList = {
  board: 'jobs',
  name: 'getJobWantedList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "uploader/job/wanted_list"
} satisfies Endpoint

/** jobs · GET* */
export const getJobWhiteList = {
  board: 'jobs',
  name: 'getJobWhiteList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "jobs/permission/"
} satisfies Endpoint

/** jobs · GET* */
export const getMSReviewDetail = {
  board: 'jobs',
  name: 'getMSReviewDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/ms_item/"+encodeURIComponent(e)+"/get_ms_review_report"
} satisfies Endpoint

/** jobs · GET* */
export const getOverseasList = {
  board: 'jobs',
  name: 'getOverseasList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "international/developer/ms_item_list/"
} satisfies Endpoint

/** jobs · GET* */
export const getOverseasOptions = {
  board: 'jobs',
  name: 'getOverseasOptions',
  method: 'GET',
  methodVerified: false,
  path: (): string => "international/developer/ms_item/get_default_model/"
} satisfies Endpoint

/** jobs · GET* */
export const getOverseasRowDetail = {
  board: 'jobs',
  name: 'getOverseasRowDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/ms_item/"+encodeURIComponent(e)+"/detail"
} satisfies Endpoint

/** jobs · GET* */
export const getUploaderIncome = {
  board: 'jobs',
  name: 'getUploaderIncome',
  method: 'GET',
  methodVerified: false,
  path: (): string => "uploader/income"
} satisfies Endpoint

/** jobs · GET* */
export const getUploaderIncomesDetail = {
  board: 'jobs',
  name: 'getUploaderIncomesDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "uploader/income/"+encodeURIComponent(e)
} satisfies Endpoint

/** jobs · GET* */
export const getUploaderIncomesList = {
  board: 'jobs',
  name: 'getUploaderIncomesList',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "uploader/job/"+encodeURIComponent(e)+"/incomes"
} satisfies Endpoint

/** jobs · GET* */
export const getUploaderJobList = {
  board: 'jobs',
  name: 'getUploaderJobList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "uploader/job/job_list"
} satisfies Endpoint

/** jobs · GET* */
export const getValidatorFileList = {
  board: 'jobs',
  name: 'getValidatorFileList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "international/developer/validator_files/"
} satisfies Endpoint

/** jobs · GET* */
export const getValidatorFileRes = {
  board: 'jobs',
  name: 'getValidatorFileRes',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/get_validator_res/"+encodeURIComponent(e)
} satisfies Endpoint

/** jobs · POST* */
export const postAdoptJob = {
  board: 'jobs',
  name: 'postAdoptJob',
  method: 'POST',
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "jobs/adopt/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** jobs · PUT */
export const postClaimJob = {
  board: 'jobs',
  name: 'postClaimJob',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "uploader/job/claim/"+encodeURIComponent(e)
} satisfies Endpoint

/** jobs · POST* */
export const postCreateJob = {
  board: 'jobs',
  name: 'postCreateJob',
  method: 'POST',
  methodVerified: false,
  path: (): string => "jobs/create_job"
} satisfies Endpoint

/** jobs · POST* */
export const postOverseasWork = {
  board: 'jobs',
  name: 'postOverseasWork',
  method: 'POST',
  methodVerified: false,
  path: (): string => "international/developer/ms_item/upload"
} satisfies Endpoint

/** jobs · PUT* */
export const putJobAppeal = {
  board: 'jobs',
  name: 'putJobAppeal',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "jobs/appeal/"+encodeURIComponent(e)
} satisfies Endpoint

/** jobs · PUT* */
export const putOverseasOnline = {
  board: 'jobs',
  name: 'putOverseasOnline',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/ms_item/"+encodeURIComponent(e)+"/online\n    "
} satisfies Endpoint

/** jobs · PUT* */
export const putOverseasReview = {
  board: 'jobs',
  name: 'putOverseasReview',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/ms_item/"+encodeURIComponent(e)+"/apply_review"
} satisfies Endpoint

/** jobs · PUT* */
export const putOverseasWork = {
  board: 'jobs',
  name: 'putOverseasWork',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/ms_item/"+encodeURIComponent(e)+"/update"
} satisfies Endpoint

/** jobs · PUT* */
export const putUpIncomesAppeal = {
  board: 'jobs',
  name: 'putUpIncomesAppeal',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "uploader/income/"+encodeURIComponent(e)+"/appeal"
} satisfies Endpoint

/** jobs · PUT* */
export const putUpIncomesApply = {
  board: 'jobs',
  name: 'putUpIncomesApply',
  method: 'PUT',
  methodVerified: false,
  path: (): string => "uploader/income/apply"
} satisfies Endpoint

/** jobs · PUT* */
export const putUpIncomesExpress = {
  board: 'jobs',
  name: 'putUpIncomesExpress',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "uploader/income/"+encodeURIComponent(e)+"/upload_express_id"
} satisfies Endpoint

/** jobs · PUT* */
export const putUploaderJobAppeal = {
  board: 'jobs',
  name: 'putUploaderJobAppeal',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "uploader/job/appeal/"+encodeURIComponent(e)
} satisfies Endpoint

/** jobs · PUT* */
export const putUploadRecord = {
  board: 'jobs',
  name: 'putUploadRecord',
  method: 'PUT',
  methodVerified: false,
  path: (): string => "international/developer/upload_validator_file/"
} satisfies Endpoint

/** jobs · PUT* */
export const putValidatPack = {
  board: 'jobs',
  name: 'putValidatPack',
  method: 'PUT',
  methodVerified: false,
  path: (e: PathArg): string => "international/developer/ms_item/"+encodeURIComponent(e)+"/validator"
} satisfies Endpoint

/** jobs · ? */
export const updateAgrtJobStatus = {
  board: 'jobs',
  name: 'updateAgrtJobStatus',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "jobs/update_agreement_job_status/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** jobs · ? */
export const updateJobInfo = {
  board: 'jobs',
  name: 'updateJobInfo',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "jobs/update_job/"+encodeURIComponent(e)
} satisfies Endpoint

/** jobs · ? */
export const updateJobStatus = {
  board: 'jobs',
  name: 'updateJobStatus',
  method: null,
  methodVerified: false,
  path: (e: PathArg, t: PathArg): string => "jobs/update_job_status/"+encodeURIComponent(e)+"/"+encodeURIComponent(t)
} satisfies Endpoint

/** operations · PUT */
export const continueFeedback = {
  board: 'operations',
  name: 'continueFeedback',
  method: 'PUT',
  methodVerified: true,
  path: (e: PathArg): string => "developer/feedback/"+encodeURIComponent(e)+"/continue_feedback"
} satisfies Endpoint

/** operations · POST */
export const deleteMail = {
  board: 'operations',
  name: 'deleteMail',
  method: 'POST',
  methodVerified: true,
  path: (): string => "mailbox/delete_many/"
} satisfies Endpoint

/** operations · GET* */
export const getAgainstCheat = {
  board: 'operations',
  name: 'getAgainstCheat',
  method: 'GET',
  methodVerified: false,
  path: (): string => "setting/custom/?name=anti_cheat_doc"
} satisfies Endpoint

/** operations · GET* */
export const getBgBlackSwitch = {
  board: 'operations',
  name: 'getBgBlackSwitch',
  method: 'GET',
  methodVerified: false,
  path: (): string => "setting/bg_black_switch/"
} satisfies Endpoint

/** operations · GET */
export const getCommonConfig = {
  board: 'operations',
  name: 'getCommonConfig',
  method: 'GET',
  methodVerified: true,
  path: (e: PathArg): string => "setting/common/?name="+encodeURIComponent(e)
} satisfies Endpoint

/** operations · GET* */
export const getContributionNetGameRank = {
  board: 'operations',
  name: 'getContributionNetGameRank',
  method: 'GET',
  methodVerified: false,
  path: (): string => "new_level/contribution_rank/netgame/"
} satisfies Endpoint

/** operations · GET* */
export const getContributionRank = {
  board: 'operations',
  name: 'getContributionRank',
  method: 'GET',
  methodVerified: false,
  path: (): string => "new_level/contribution_rank/"
} satisfies Endpoint

/** operations · GET* */
export const getDay_summary = {
  board: 'operations',
  name: 'getDay_summary',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/day_summary/"
} satisfies Endpoint

/** operations · GET* */
export const getDayAnalysis = {
  board: 'operations',
  name: 'getDayAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "data_analysis"+String(e).split("/").map(encodeURIComponent).join("/")+"day_detail/"
} satisfies Endpoint

/** operations · GET* */
export const getDaySumAnalysis = {
  board: 'operations',
  name: 'getDaySumAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "data_analysis"+String(e).split("/").map(encodeURIComponent).join("/")+"day_aggregation/"
} satisfies Endpoint

/** operations · GET* */
export const getDayTopN = {
  board: 'operations',
  name: 'getDayTopN',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "data_analysis"+String(e).split("/").map(encodeURIComponent).join("/")+"day_top_N/"
} satisfies Endpoint

/** operations · GET* */
export const getDeveloper = {
  board: 'operations',
  name: 'getDeveloper',
  method: 'GET',
  methodVerified: false,
  path: (): string => "developer"
} satisfies Endpoint

/** operations · GET* */
export const getDeveloperInfo = {
  board: 'operations',
  name: 'getDeveloperInfo',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "admin/user/"+encodeURIComponent(e)
} satisfies Endpoint

/** operations · GET* */
export const getDeveloperInfoChangeSetting = {
  board: 'operations',
  name: 'getDeveloperInfoChangeSetting',
  method: 'GET',
  methodVerified: false,
  path: (): string => "setting/common/?name=developer_info_change_setting"
} satisfies Endpoint

/** operations · GET* */
export const getFansData = {
  board: 'operations',
  name: 'getFansData',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "data_analysis"+String(e).split("/").map(encodeURIComponent).join("/")
} satisfies Endpoint

/** operations · GET* */
export const getFeedbackRecord = {
  board: 'operations',
  name: 'getFeedbackRecord',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "/developer/feedback/"+encodeURIComponent(e)+"/get_history"
} satisfies Endpoint

/** operations · GET* */
export const getFlowDayAnalysis = {
  board: 'operations',
  name: 'getFlowDayAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/flow_day_detail/"
} satisfies Endpoint

/** operations · GET* */
export const getFlowDaySumAnalysis = {
  board: 'operations',
  name: 'getFlowDaySumAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/flow_day_aggregation/"
} satisfies Endpoint

/** operations · GET* */
export const getGuideDetail = {
  board: 'operations',
  name: 'getGuideDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "/setting/international_guide/"+encodeURIComponent(e)+"/detail"
} satisfies Endpoint

/** operations · GET* */
export const getImageConfig = {
  board: 'operations',
  name: 'getImageConfig',
  method: 'GET',
  methodVerified: false,
  path: (): string => "others/load-image-config"
} satisfies Endpoint

/** operations · GET* */
export const getIssues = {
  board: 'operations',
  name: 'getIssues',
  method: 'GET',
  methodVerified: false,
  path: (): string => "issues/"
} satisfies Endpoint

/** operations · GET* */
export const getItemHotWeekRank = {
  board: 'operations',
  name: 'getItemHotWeekRank',
  method: 'GET',
  methodVerified: false,
  path: (): string => "square/us_hot_item_week_rank/"
} satisfies Endpoint

/** operations · GET* */
export const getMailDetail = {
  board: 'operations',
  name: 'getMailDetail',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "mailbox/"+encodeURIComponent(e)
} satisfies Endpoint

/** operations · GET* */
export const getMailList = {
  board: 'operations',
  name: 'getMailList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "mailbox/"
} satisfies Endpoint

/** operations · GET* */
export const getMailNewCount = {
  board: 'operations',
  name: 'getMailNewCount',
  method: 'GET',
  methodVerified: false,
  path: (): string => "mailbox/unread/count"
} satisfies Endpoint

/** operations · GET* */
export const getMonthAnalysis = {
  board: 'operations',
  name: 'getMonthAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (e: PathArg): string => "data_analysis"+String(e).split("/").map(encodeURIComponent).join("/")+"month_detail/"
} satisfies Endpoint

/** operations · GET* */
export const getNewIssues = {
  board: 'operations',
  name: 'getNewIssues',
  method: 'GET',
  methodVerified: false,
  path: (): string => "new_issue/"
} satisfies Endpoint

/** operations · GET* */
export const getNewLevelSetting = {
  board: 'operations',
  name: 'getNewLevelSetting',
  method: 'GET',
  methodVerified: false,
  path: (): string => "new_level/settings/"
} satisfies Endpoint

/** operations · GET* */
export const getOverseasGuideList = {
  board: 'operations',
  name: 'getOverseasGuideList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "setting/international_guides/"
} satisfies Endpoint

/** operations · GET* */
export const getOwnLevel = {
  board: 'operations',
  name: 'getOwnLevel',
  method: 'GET',
  methodVerified: false,
  path: (): string => "new_level/"
} satisfies Endpoint

/** operations · GET* */
export const getPEPerformance = {
  board: 'operations',
  name: 'getPEPerformance',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/vega_data/"
} satisfies Endpoint

/** operations · GET* */
export const getRankList = {
  board: 'operations',
  name: 'getRankList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "square/rank_list/"
} satisfies Endpoint

/** operations · GET* */
export const getRankList_us = {
  board: 'operations',
  name: 'getRankList_us',
  method: 'GET',
  methodVerified: false,
  path: (): string => "square/us_rank_list/"
} satisfies Endpoint

/** operations · GET* */
export const getRankListInfo = {
  board: 'operations',
  name: 'getRankListInfo',
  method: 'GET',
  methodVerified: false,
  path: (): string => "square/rank_list_item_info/"
} satisfies Endpoint

/** operations · GET* */
export const getRedSpotCnt = {
  board: 'operations',
  name: 'getRedSpotCnt',
  method: 'GET',
  methodVerified: false,
  path: (): string => "others/red-spots"
} satisfies Endpoint

/** operations · GET* */
export const getRefundDayAnalysis = {
  board: 'operations',
  name: 'getRefundDayAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/refund_data/day_detail/"
} satisfies Endpoint

/** operations · GET* */
export const getRefundDayList = {
  board: 'operations',
  name: 'getRefundDayList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/day_detail/"
} satisfies Endpoint

/** operations · GET* */
export const getRefundList = {
  board: 'operations',
  name: 'getRefundList',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/refund_reason/"
} satisfies Endpoint

/** operations · GET* */
export const getRuleBreak = {
  board: 'operations',
  name: 'getRuleBreak',
  method: 'GET',
  methodVerified: false,
  path: (): string => "new_level/rule_break/"
} satisfies Endpoint

/** operations · GET* */
export const getShowDataAnalysis = {
  board: 'operations',
  name: 'getShowDataAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/is_show/"
} satisfies Endpoint

/** operations · GET* */
export const getSquareAnalysis = {
  board: 'operations',
  name: 'getSquareAnalysis',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/overview/"
} satisfies Endpoint

/** operations · GET* */
export const getSquareData = {
  board: 'operations',
  name: 'getSquareData',
  method: 'GET',
  methodVerified: false,
  path: (): string => "square/content/"
} satisfies Endpoint

/** operations · GET* */
export const getSquareNews = {
  board: 'operations',
  name: 'getSquareNews',
  method: 'GET',
  methodVerified: false,
  path: (): string => "square/news/"
} satisfies Endpoint

/** operations · GET* */
export const getStudioDetail = {
  board: 'operations',
  name: 'getStudioDetail',
  method: 'GET',
  methodVerified: false,
  path: (): string => "developer/feedback/get_detail/"
} satisfies Endpoint

/** operations · GET* */
export const getWishlistDayDetail = {
  board: 'operations',
  name: 'getWishlistDayDetail',
  method: 'GET',
  methodVerified: false,
  path: (): string => "data_analysis/wishlist/day_detail/"
} satisfies Endpoint

/** operations · POST* */
export const postComMatainList = {
  board: 'operations',
  name: 'postComMatainList',
  method: 'POST',
  methodVerified: false,
  path: (): string => "mailbox/get_maintain_items"
} satisfies Endpoint

/** operations · POST* */
export const postFeedBack = {
  board: 'operations',
  name: 'postFeedBack',
  method: 'POST',
  methodVerified: false,
  path: (): string => "developer/feedback/add_feedback/"
} satisfies Endpoint

/** operations · POST */
export const readMail = {
  board: 'operations',
  name: 'readMail',
  method: 'POST',
  methodVerified: true,
  path: (): string => "mailbox/read_mail/"
} satisfies Endpoint

/** operations · POST */
export const readSportRemove = {
  board: 'operations',
  name: 'readSportRemove',
  method: 'POST',
  methodVerified: true,
  path: (): string => "others/red-spots-remove"
} satisfies Endpoint

/** operations · ? */
export const recordMailRead = {
  board: 'operations',
  name: 'recordMailRead',
  method: null,
  methodVerified: false,
  path: (): string => "mailbox/record_mail_read/"
} satisfies Endpoint

/** operations · POST */
export const salog = {
  board: 'operations',
  name: 'salog',
  method: 'POST',
  methodVerified: true,
  path: (): string => "salog/"
} satisfies Endpoint

/** operations · GET */
export const showNewIssues = {
  board: 'operations',
  name: 'showNewIssues',
  method: 'GET',
  methodVerified: true,
  path: (): string => "new_issue/show_new_version/"
} satisfies Endpoint

/** operations · ? */
export const updateFeedbackInfo = {
  board: 'operations',
  name: 'updateFeedbackInfo',
  method: null,
  methodVerified: false,
  path: (e: PathArg): string => "developer/feedback/update/"+encodeURIComponent(e)
} satisfies Endpoint

/** content · GET */
export const getAdvPlanList = {
  board: 'content',
  name: 'getAdvPlanList',
  method: 'GET',
  methodVerified: true,
  path: (): string => "items/adv_plan"
} satisfies Endpoint

/** commerce · GET */
export const getAdvIncomesList = {
  board: 'commerce',
  name: 'getAdvIncomesList',
  method: 'GET',
  methodVerified: true,
  path: (): string => "adv/item_income_list"
} satisfies Endpoint

/** 全部 396 个端点，按名称索引。 */
export const endpoints = {
  applyReviewActivity,
  cancelJoinDiscountActivity,
  confirmBatchGiftPay,
  createBatchGiftOrder,
  deleteBatchGiftOrder,
  getAuctionHistoryData,
  getBatchGiftDetail,
  getBatchGiftList,
  getBatchGiftReport,
  getBatchGiftTemplate,
  getCouponActivity,
  getCouponDetail,
  getDataReport,
  getDiscountActivity,
  getDiscountActivityCandidate,
  getDiscountActivityItems,
  getGoodGroups,
  getGoodGroupsByGameType,
  getGoodsDetail,
  getGoodsDetailByGameType,
  getGoodsInfo,
  getGoodsList,
  getGoodsListByGameType,
  getGoodsSummary,
  getIncentAcDetail,
  getIncentiveActivityList,
  getIncentiveFundConfig,
  getIncentiveHistoryList,
  getIncomes,
  getIncomesDetail,
  getModuleActivity,
  getModuleActivityDetail,
  getMyApplyList,
  getPositon,
  getPromotionCoupon,
  getPromotionCouponRecord,
  getReviewActivity,
  getServerActivity,
  getServerActivityApplyList,
  getSwitch,
  getVaildItems,
  gotModuleActivity,
  handleDeleteGood,
  handleGood,
  handleGoodByGameType,
  joinCouponActivity,
  joinDiscountActivityItem,
  joinServerActivity,
  operateGroup,
  operateGroupByGameType,
  payAuction,
  postApplyInvoice,
  postApplyToAuction,
  postAuctionDeposit,
  postDepositCreate,
  postEInvoiceUoload,
  postGoods,
  postGoodsByGameType,
  postGoodsList,
  postGoodsListByGameType,
  postHotItemApply,
  postRecharge,
  postUseCoupon,
  promotionCanApply,
  promotionCanAuction,
  promotionPositionApply,
  promotionPositionDetail,
  putIncomesAppeal,
  putIncomesApply,
  putIncomesExpress,
  refundDeposit,
  sendBatchGiftPayCode,
  signUpActivity,
  sortGroup,
  sortGroupByGameType,
  submitActivityItem,
  updateApplyRecord,
  updateHotItemApply,
  updateServerActivity,
  addContentItem,
  addRelate,
  applyUrgent,
  cancelRelate,
  changeCombineStatus,
  changeContentStatus,
  changeItemStatus,
  changeSuitStatus,
  commentReply,
  createCombine,
  deleteCollection,
  deleteItem,
  feedbackReply,
  getAchievementPermission,
  getAdvDailyLimit,
  getApplyContent,
  getCategory,
  getCollectionDetail,
  getCollectionList,
  getCollectionRelateList,
  getCollectionSwith,
  getCombineDetail,
  getCombineList,
  getComboFeedback,
  getCommentsList,
  getCommercialList,
  getContentDetail,
  getContentList,
  getCraftsAvailableSubjects,
  getCraftsPlans,
  getCraftsPlansList,
  getCurrentSubject,
  getFeedbackList,
  getFeedbackLogFile,
  getFeedbacks,
  getGlobalPermission,
  getIncomesList,
  getIPInfo,
  getItemGuide,
  getJavaPermission,
  getLobbyIncomesList,
  getLotteryList,
  getMcConstants,
  getOfficialLinkage,
  getOrderDetail,
  getPersonaList,
  getPersonaSuit,
  getPETagList,
  getPremiumApplication,
  getQueueLength,
  getRequirements,
  getReviewFeedback,
  getSignByGameType,
  getSubmissionQuota,
  getTableList,
  getTutorial,
  itemPerfReviewPassApply,
  itemPerfServiceApply,
  operateCollection,
  operateCollectionComp,
  postCandidates,
  postCategory,
  postCollectionCreate,
  postCommercial,
  postCraftsPlans,
  postFlashSaleApply,
  postFlashSaleHistory,
  postFlashSaleNum,
  postItemCopy,
  postItemGuide,
  postItemPrice,
  postlobbyConfig,
  postPersonaSuit,
  postPlayPlanByIds,
  postStorageKey,
  putCombineToUnion,
  putComboExemptReview,
  putCraftsPlansReview,
  putExemptReview,
  putMulti,
  putMultiSwitch,
  putOwnerUnion,
  putPartnerUnion,
  putRefreshUnionToken,
  putServerKey,
  resetSignByGameType,
  searchSuitSubs,
  submitPremiumApplication,
  updateCollectionCreate,
  updateCombine,
  updateContentItem,
  updatePremiumApplication,
  updatePublicKey,
  getFilepick,
  getFilepickToken,
  getFpToken,
  getPrivate,
  getWikiMod,
  addServerIp,
  applyConsole,
  changePeApplicationStatus,
  copyToWorlds,
  deleteApply,
  deleteWorld,
  deleteWorldGroup,
  getApply,
  getAuthInfo,
  getCloudServerSpecs,
  getCommands,
  getConsole,
  getConsoleUrl,
  getDbTable,
  getDeleteWorldAuthcode,
  getDownloadKey,
  getLocalIp,
  getMachineConfig,
  getMainWorld,
  getMenus,
  getMiniMachine,
  getPeServerApplications,
  getPeServerApplicationServerInfo,
  getPublicKey,
  getServerDetail,
  getServeRentList,
  getServerIpList,
  getServers,
  getServersChargeInfo,
  getServersResources,
  getServerUsage,
  getServerUseData,
  getWorlds,
  netServerReviewDateInfo,
  postApplyMachine,
  postChangePCApplications,
  postChangeThirdPartyApplications,
  postCloneWorld,
  postConsole,
  postCreateApplications,
  postCreatePCApplications,
  postCreatThirdPartyApplications,
  postMachineRefund,
  postMachineRent,
  postMachineRentDefer,
  postPeApplication,
  postScheduledJobs,
  postServersCreate,
  postSubsession,
  postWorld,
  postWorldGroup,
  putAppeal,
  putCancelReturn,
  putMainWorld,
  putServer,
  putServersCancel,
  putServersChange,
  putServerstate,
  putToReturn,
  putWorldAlias,
  putWorldGroup,
  removeServerIp,
  addMember,
  applyEnterpriseChange,
  applyIndividualChange,
  AuctionAgreement,
  cancelEnterpriseChange,
  cancelIndividualChange,
  deleteBindGameAccount,
  deleteMember,
  downloadEnterpriseChangeTemplate,
  downloadIndividualChangeTemplate,
  getAgreement,
  getAuthcode,
  getChecknickname,
  getDownload,
  getEmailAuthcode,
  getEnterpriseChangeApply,
  getIncomeInfo2,
  getIndividualChangeApply,
  getJudgeToken,
  getLogoffInfo,
  getMembers,
  getPeVersion,
  getPrivateEmailList,
  getRegisterInfo,
  getUserAuthInfo,
  getUserInfo,
  getUserLogoffAuthCode,
  getUserTypeApply,
  postAgreementReaded,
  postAgreementView,
  postApplyTestMoney,
  postBindGameAccount,
  postCompanyTax,
  postEnterpriseApply,
  postIncomeInfo,
  postIncomeInfo2,
  postPrepareAuth,
  postPrepareUpAuth,
  postPrivateEmailBind,
  postPrivateEmailSendVerifyCode,
  postPrivateEmailUnbind,
  postRegister,
  postRegisterOversea,
  postReRegister,
  postReRegisterOversea,
  postSubAccountAuthInfo,
  postUpdateAuthorInfo,
  postUpdateCdkCode,
  postUpdateMobile,
  postUpdateQQ,
  postUpdateUserInfo,
  postUploaderRegister,
  postUploaderReRegister,
  postUserLogin,
  postUserLoginOversea,
  postUserLogoff,
  postUserLogoffValidation,
  postUserLogout,
  postUserTypeApply,
  putSubAccountAuth,
  putSubAuthCode,
  putUserType,
  putWithholdAuthFile,
  searchMembers,
  setBetaLoginPermission,
  setCoreSwitch,
  setMemberPermission,
  setMemberRole,
  cancelOverseasReview,
  getAgreements,
  getJobAllCount,
  getJobDetail,
  getJobList,
  getJobWantedList,
  getJobWhiteList,
  getMSReviewDetail,
  getOverseasList,
  getOverseasOptions,
  getOverseasRowDetail,
  getUploaderIncome,
  getUploaderIncomesDetail,
  getUploaderIncomesList,
  getUploaderJobList,
  getValidatorFileList,
  getValidatorFileRes,
  postAdoptJob,
  postClaimJob,
  postCreateJob,
  postOverseasWork,
  putJobAppeal,
  putOverseasOnline,
  putOverseasReview,
  putOverseasWork,
  putUpIncomesAppeal,
  putUpIncomesApply,
  putUpIncomesExpress,
  putUploaderJobAppeal,
  putUploadRecord,
  putValidatPack,
  updateAgrtJobStatus,
  updateJobInfo,
  updateJobStatus,
  continueFeedback,
  deleteMail,
  getAgainstCheat,
  getBgBlackSwitch,
  getCommonConfig,
  getContributionNetGameRank,
  getContributionRank,
  getDay_summary,
  getDayAnalysis,
  getDaySumAnalysis,
  getDayTopN,
  getDeveloper,
  getDeveloperInfo,
  getDeveloperInfoChangeSetting,
  getFansData,
  getFeedbackRecord,
  getFlowDayAnalysis,
  getFlowDaySumAnalysis,
  getGuideDetail,
  getImageConfig,
  getIssues,
  getItemHotWeekRank,
  getMailDetail,
  getMailList,
  getMailNewCount,
  getMonthAnalysis,
  getNewIssues,
  getNewLevelSetting,
  getOverseasGuideList,
  getOwnLevel,
  getPEPerformance,
  getRankList,
  getRankList_us,
  getRankListInfo,
  getRedSpotCnt,
  getRefundDayAnalysis,
  getRefundDayList,
  getRefundList,
  getRuleBreak,
  getShowDataAnalysis,
  getSquareAnalysis,
  getSquareData,
  getSquareNews,
  getStudioDetail,
  getWishlistDayDetail,
  postComMatainList,
  postFeedBack,
  readMail,
  readSportRemove,
  recordMailRead,
  salog,
  showNewIssues,
  updateFeedbackInfo,
  getAdvPlanList,
  getAdvIncomesList,
} as const
