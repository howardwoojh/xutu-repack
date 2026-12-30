import type { TierId } from '../lib/rules'
import { assetUrl } from '../lib/assets'

// DEMO DATA — merchants and offers are fictional and imply no real partnership.

export type RewardCat = 'coupon' | 'coffee' | 'discount' | 'daily' | 'eco' | 'charity'

export const REWARD_CATS: { id: RewardCat; label: string }[] = [
  { id: 'coupon', label: '商家优惠券' },
  { id: 'coffee', label: '咖啡券' },
  { id: 'discount', label: '购物折扣' },
  { id: 'daily', label: '生活用品' },
  { id: 'eco', label: '环保产品' },
  { id: 'charity', label: '公益捐赠' },
]

export interface Reward {
  id: string
  cat: RewardCat
  title: string
  merchant: string
  /** Local product photo. Digital rewards keep the category artwork. */
  image?: string
  imageFit?: 'cover' | 'contain'
  cost: number
  stock: number
  /** days the coupon stays valid after redemption; 0 = no expiry (donations) */
  validDays: number
  desc: string
  terms: string[]
  limitPerUser?: number
  tierMin?: TierId
  featured?: boolean
}

const couponTerms = ['每笔订单限用一张，不可叠加其他优惠', '兑换后不可退回积分', '请在有效期内使用，过期作废']
const pickupTerms = ['凭提货码到任一演示驿站领取', '兑换后不可退回积分', '请在有效期内领取']
const charityTerms = ['公益项目为演示内容，不代表真实捐赠', '捐赠后生成电子证书，不可撤回']

export const REWARDS: Reward[] = [
  { id: 'r01', cat: 'coupon', title: '满 59 减 15 优惠券', merchant: '禾木生活', cost: 120, stock: 200, validDays: 30, desc: '禾木生活线上店铺通用，日用百货均可使用。', terms: couponTerms, featured: true },
  { id: 'r02', cat: 'coupon', title: '满 199 减 40 优惠券', merchant: '山野集', cost: 260, stock: 80, validDays: 30, desc: '山野集户外用品店铺通用。', terms: couponTerms },
  { id: 'r03', cat: 'coupon', title: '洗衣服务 20 元抵扣券', merchant: '净白洗衣', cost: 200, stock: 60, validDays: 45, desc: '到店或上门取件均可抵扣。', terms: couponTerms },

  { id: 'r04', cat: 'coffee', title: '美式咖啡兑换券（中杯）', merchant: '栖木咖啡', cost: 180, stock: 120, validDays: 14, desc: '到店出示兑换码即可领取一杯中杯美式。自带杯再减 2 元。', terms: ['每人限兑 2 张', ...couponTerms.slice(1)], limitPerUser: 2, featured: true },
  { id: 'r05', cat: 'coffee', title: '任意饮品第二杯半价', merchant: '栖木咖啡', cost: 80, stock: 300, validDays: 14, desc: '同一订单内第二杯饮品半价。', terms: couponTerms },
  { id: 'r06', cat: 'coffee', title: '手冲咖啡体验券', merchant: '山隅咖啡', cost: 320, stock: 30, validDays: 21, desc: '单品手冲一杯，由咖啡师现场冲煮。', terms: couponTerms, tierMin: 'explorer' },

  { id: 'r07', cat: 'discount', title: '全场 9 折券', merchant: '青柠超市', cost: 150, stock: 150, validDays: 30, desc: '青柠超市门店及线上通用，特价商品除外。', terms: couponTerms, featured: true },
  { id: 'r08', cat: 'discount', title: '生鲜 85 折券', merchant: '青柠超市', cost: 220, stock: 90, validDays: 14, desc: '蔬果、肉禽、水产类商品可用。', terms: couponTerms },
  { id: 'r09', cat: 'discount', title: '包邮券（免运费一次）', merchant: '循环包装合作商家通用', cost: 90, stock: 500, validDays: 60, desc: '在支持循环包装的演示商家下单时免一次运费。', terms: couponTerms },

  { id: 'r10', cat: 'daily', title: '可降解垃圾袋 3 卷', merchant: '续途选品', image: assetUrl('images/rewards/r10-trash-bags.jpg'), imageFit: 'contain', cost: 240, stock: 40, validDays: 30, desc: '45 × 50 cm，每卷 20 只。', terms: pickupTerms },
  { id: 'r11', cat: 'daily', title: '棉质洗碗布 2 条', merchant: '续途选品', image: assetUrl('images/rewards/r11-dishcloths.jpg'), cost: 160, stock: 55, validDays: 30, desc: '可机洗，重复使用替代一次性抹布。', terms: pickupTerms },
  { id: 'r12', cat: 'daily', title: '补充装洗手液 500 ml', merchant: '续途选品', image: assetUrl('images/rewards/r12-soap-refill.jpg'), imageFit: 'contain', cost: 300, stock: 0, validDays: 30, desc: '袋装补充，减少塑料瓶使用。', terms: pickupTerms },

  { id: 'r13', cat: 'eco', title: '不锈钢随行杯 350 ml', merchant: '续途选品', image: assetUrl('images/rewards/r13-travel-cup.jpg'), imageFit: 'contain', cost: 600, stock: 5, validDays: 30, desc: '双层真空保温，适配大多数咖啡店杯托。', terms: pickupTerms, featured: true },
  { id: 'r14', cat: 'eco', title: '可折叠购物袋', merchant: '续途选品', image: assetUrl('images/rewards/r14-foldable-bag.jpg'), imageFit: 'contain', cost: 280, stock: 70, validDays: 30, desc: '再生聚酯面料，承重 10 kg，折叠后可放入口袋。', terms: pickupTerms },
  { id: 'r15', cat: 'eco', title: '竹纤维餐具套装', merchant: '续途选品', image: assetUrl('images/rewards/r15-bamboo-cutlery.jpg'), cost: 420, stock: 20, validDays: 30, desc: '筷、勺、叉及收纳袋，外出就餐随身带。', terms: pickupTerms, tierMin: 'champion' },

  { id: 'r16', cat: 'charity', title: '捐种一棵树苗', merchant: '演示公益项目 · 城市绿廊', cost: 200, stock: 9999, validDays: 0, desc: '用积分支持一棵树苗的种植与首年养护（演示项目）。', terms: charityTerms },
  { id: 'r17', cat: 'charity', title: '为乡村图书角捐 1 本书', merchant: '演示公益项目 · 书页计划', cost: 100, stock: 9999, validDays: 0, desc: '用积分为乡村小学图书角添置一本童书（演示项目）。', terms: charityTerms },
  { id: 'r18', cat: 'charity', title: '支持河道清洁行动 1 小时', merchant: '演示公益项目 · 清流行动', cost: 150, stock: 9999, validDays: 0, desc: '用积分支持志愿者河道清洁 1 小时的物料（演示项目）。', terms: charityTerms },
]

export const rewardById = (id: string | undefined) => REWARDS.find((r) => r.id === id)
export const catLabel = (c: RewardCat) => REWARD_CATS.find((x) => x.id === c)!.label
export const INITIAL_STOCK: Record<string, number> = Object.fromEntries(REWARDS.map((r) => [r.id, r.stock]))
