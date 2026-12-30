import type { LedgerEntry, PkgType, ReturnRecord } from '../lib/rules'
import type { AccountStatus, BagSize, DepositMode, DepositStatus } from '../lib/deposit'
import type { RewardCat } from '../data/rewards'

export type PkgStatus = 'shipped' | 'delivered' | 'pending' | 'returning' | 'returned' | 'cleaning' | 'ready'

export const PKG_STATUS: { id: PkgStatus; en: string; zh: string; desc: string }[] = [
  { id: 'shipped', en: 'Shipped', zh: '已发货', desc: '商家已用循环包装发货' },
  { id: 'delivered', en: 'Delivered', zh: '已签收', desc: '包装已送达，请取出商品' },
  { id: 'pending', en: 'Pending Return', zh: '待归还', desc: '请把包装送到任一回收网点' },
  { id: 'returning', en: 'Returning', zh: '归还确认中', desc: '已在网点交付，系统核验中' },
  { id: 'returned', en: 'Returned', zh: '归还成功', desc: '核验通过，积分已发放' },
  { id: 'cleaning', en: 'Cleaning', zh: '清洁与检修', desc: '包装在处理中心清洁、检修' },
  { id: 'ready', en: 'Ready for Reuse', zh: '等待再次使用', desc: '包装已入库，等待下一次发货' },
]
export const statusMeta = (s: PkgStatus) => PKG_STATUS.find((x) => x.id === s)!
export const statusIndex = (s: PkgStatus) => PKG_STATUS.findIndex((x) => x.id === s)

export interface PkgEvent {
  status: PkgStatus
  at: number
  note?: string
}

export interface Pkg {
  id: string
  orderId: string
  type: PkgType
  /** 循环袋只有 M、L 两个尺码 */
  size: BagSize
  merchant: string
  item: string
  status: PkgStatus
  /** which reuse cycle this package is currently on */
  cycle: number
  shippedAt: number
  deliveredAt: number | null
  returnDueAt: number | null
  graceUntil: number | null
  depositMode: DepositMode
  depositAmount: number
  depositStatus: DepositStatus
  pointsStatus: 'pending' | 'issued'
  stationId?: string
  events: PkgEvent[]
  past: { cycle: number; returnedAt: number }[]
}

export const cycleId = (p: Pick<Pkg, 'id' | 'cycle'>) => `${p.id}-C${p.cycle}`
export const pkgTypeName = (_t?: PkgType) => '循环袋'
export const DESIGN_LIFE: Record<PkgType, number> = { bag: 50 }

export interface Coupon {
  id: string
  rewardId: string
  title: string
  merchant: string
  cat: RewardCat
  cost: number
  code: string
  status: 'unused' | 'used' | 'expired'
  redeemedAt: number
  /** null = no expiry (donation certificate) */
  expiresAt: number | null
  usedAt?: number
  orderId: string
}

export interface Notice {
  id: string
  kind: 'return' | 'points' | 'activity' | 'coupon' | 'deposit' | 'system'
  title: string
  body: string
  at: number
  read: boolean
  to?: string
}

export interface Appeal {
  id: string
  pkgId: string
  reason: string
  detail: string
  at: number
  status: 'submitted' | 'reviewing' | 'resolved'
}

export interface DepositTransaction {
  id: string
  key: string
  pkgId: string
  orderId: string
  type: 'freeze' | 'refund'
  amount: number
  status: 'completed' | 'pending' | 'failed'
  at: number
  note: string
}

export interface State {
  version: number
  seededAt: number
  onboarded: boolean
  user: { name: string; phone: string; community: string; city: string; joinedAt: number; accountStatus: AccountStatus }
  /** null = never asked */
  locationGranted: boolean | null
  favorites: string[]
  packages: Pkg[]
  stationState: Record<string, { used: number; closed: boolean }>
  ledger: LedgerEntry[]
  returns: ReturnRecord[]
  coupons: Coupon[]
  stock: Record<string, number>
  notices: Notice[]
  appeals: Appeal[]
  depositLedger: DepositTransaction[]
  /** friend ids whose invite reward has been credited */
  invited: string[]
  /** demo switch: make the next verification fail to show the appeal path */
  failNextVerify: boolean
  prefs: { notifyReturn: boolean; notifyPoints: boolean; notifyActivity: boolean; notifyCoupon: boolean }
  feedback: { at: number; text: string }[]
}
