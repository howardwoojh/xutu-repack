import { DAY, POINTS, appendLedger, settleReturn, weekStart, weekKey, type LedgerEntry, type ReturnRecord } from '../lib/rules'
import { BAG_DEPOSIT, graceDeadline, returnDeadline, type BagSize, type DepositMode, type DepositStatus } from '../lib/deposit'
import { INITIAL_STATION_STATE, stationById } from '../data/stations'
import { INITIAL_STOCK, rewardById } from '../data/rewards'
import type { Coupon, DepositTransaction, Notice, Pkg, PkgEvent, PkgStatus, State } from './types'

const HOUR = 3_600_000

function events(list: [PkgStatus, number, string?][]): PkgEvent[] {
  return list.map(([status, at, note]) => ({ status, at, note }))
}

function past(cycle: number, lastAt: number): Pkg['past'] {
  return Array.from({ length: cycle - 1 }, (_, i) => ({
    cycle: cycle - 1 - i,
    returnedAt: lastAt - (i + 1) * 24 * DAY - i * 3 * DAY,
  }))
}

export function couponCode(seed: string) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  const a = h.toString(36).toUpperCase().padStart(7, '0').slice(-7)
  return `RP-${a.slice(0, 3)}${a.slice(3)}-${String(h % 10000).padStart(4, '0')}`
}

/** Builds the whole demo world relative to `now`, replaying history through the real rules. */
export function buildSeed(now: number): State {
  const M = weekStart(now)
  let ledger: LedgerEntry[] = []
  let returns: ReturnRecord[] = []

  const earn = (key: string, source: LedgerEntry['source'], title: string, points: number, at: number) => {
    ledger = appendLedger(ledger, { key, source, title, points, at }).ledger
  }
  const ret = (pkgId: string, cycle: number, stationId: string, at: number, heldDays: number) => {
    const res = settleReturn(ledger, returns, {
      cycleId: `${pkgId}-C${cycle}`,
      pkgId,
      type: 'bag',
      deliveredAt: at - heldDays * DAY,
      stationId,
      stationName: stationById(stationId)!.name,
      at,
    })
    ledger = res.ledger
    returns = res.returns
  }
  const coupons: Coupon[] = []
  const spend = (rewardId: string, at: number, status: Coupon['status'], usedAt?: number) => {
    const r = rewardById(rewardId)!
    const orderId = `RD${String(coupons.length + 1).padStart(5, '0')}`
    const res = appendLedger(ledger, { key: `redeem:seed-${orderId}`, source: 'redeem', title: `兑换 ${r.title}`, points: -r.cost, at, ref: orderId })
    if (!res.ok) return
    ledger = res.ledger
    coupons.push({
      id: `C${String(coupons.length + 1).padStart(4, '0')}`,
      rewardId,
      title: r.title,
      merchant: r.merchant,
      cat: r.cat,
      cost: r.cost,
      code: couponCode(orderId),
      status,
      redeemedAt: at,
      expiresAt: r.validDays ? at + r.validDays * DAY : null,
      usedAt,
      orderId,
    })
  }

  // --- history, strictly chronological so the no-negative rule holds at every step
  const t1 = M - 61 * DAY + 10 * HOUR
  const t2 = M - 54 * DAY + 18 * HOUR
  const t3 = M - 40 * DAY + 12 * HOUR
  const t4 = M - 19 * DAY + 19 * HOUR
  const t5 = M - 11 * DAY + 9 * HOUR
  const t6 = M - 2 * DAY + 15 * HOUR

  earn('welcome:once', 'welcome', '新用户欢迎积分', POINTS.welcome, t1 - 3 * DAY)
  ret('RP-B-231455', 2, 's01', t1, 3)
  ret('RP-B-115032', 4, 's14', t2, 4)
  earn(`task:weekly-1:${weekKey(t2)}`, 'task', '每周挑战 · 本周归还 1 件', 30, t2 + HOUR)
  spend('r05', M - 50 * DAY, 'expired')
  ret('RP-B-233871', 1, 's05', t3, 10)
  earn('invite:f01', 'invite', '邀请好友 · 林见川完成首次归还', POINTS.invite, M - 30 * DAY)
  ret('RP-B-238120', 2, 's02', t4, 5)
  spend('r04', M - 17 * DAY, 'used', M - 15 * DAY)
  ret('RP-B-117090', 6, 's14', t5, 6)
  spend('r07', M - 9 * DAY, 'unused')
  ret('RP-B-239544', 3, 's01', t6, 2)

  const packages: Pkg[] = [
    {
      ...protection(1, 'M', 'credit_free', 'waived', now - 5 * DAY, now - 2 * DAY),
      id: 'RP-B-240817', type: 'bag', size: 'M', merchant: '禾木生活', item: '家居日用', status: 'pending', cycle: 4, deliveredAt: now - 2 * DAY,
      events: events([['shipped', now - 5 * DAY], ['delivered', now - 2 * DAY], ['pending', now - 2 * DAY + HOUR]]),
      past: past(4, now - 20 * DAY),
    },
    {
      ...protection(2, 'L', 'paid', 'frozen', now - 15 * DAY, now - 12 * DAY),
      id: 'RP-B-118205', type: 'bag', size: 'L', merchant: '山野集', item: '户外用品', status: 'pending', cycle: 7, deliveredAt: now - 12 * DAY,
      events: events([['shipped', now - 15 * DAY], ['delivered', now - 12 * DAY], ['pending', now - 12 * DAY + HOUR]]),
      past: past(7, now - 30 * DAY),
    },
    {
      ...protection(3, 'M', 'credit_free', 'waived', now - 2 * DAY, now - 3 * HOUR),
      id: 'RP-B-240911', type: 'bag', size: 'M', merchant: '栖木咖啡', item: '咖啡豆', status: 'delivered', cycle: 2, deliveredAt: now - 3 * HOUR,
      events: events([['shipped', now - 2 * DAY], ['delivered', now - 3 * HOUR]]),
      past: past(2, now - 26 * DAY),
    },
    {
      ...protection(4, 'M', 'paid', 'frozen', now - 20 * HOUR, null),
      id: 'RP-B-118377', type: 'bag', size: 'M', merchant: '青柠超市', item: '生鲜食品', status: 'shipped', cycle: 3, deliveredAt: null,
      events: events([['shipped', now - 20 * HOUR]]),
      past: past(3, now - 18 * DAY),
    },
    {
      ...protection(5, 'M', 'paid', 'frozen', now - 8 * DAY, now - 5 * DAY),
      id: 'RP-B-240102', type: 'bag', size: 'M', merchant: '禾木生活', item: '服饰', status: 'returning', cycle: 5, deliveredAt: now - 5 * DAY, stationId: 's05',
      events: events([['shipped', now - 8 * DAY], ['delivered', now - 5 * DAY], ['pending', now - 5 * DAY + HOUR], ['returning', now - 20 * 60_000, '已在网点交付，等待系统核验']]),
      past: past(5, now - 28 * DAY),
    },
    {
      ...protection(6, 'L', 'paid', 'refund_pending', t6 - 5 * DAY, t6 - 2 * DAY, 'issued'),
      id: 'RP-B-239544', type: 'bag', size: 'L', merchant: '山野集', item: '户外用品', status: 'returned', cycle: 3, deliveredAt: t6 - 2 * DAY, stationId: 's01',
      events: events([['shipped', t6 - 5 * DAY], ['delivered', t6 - 2 * DAY], ['pending', t6 - 2 * DAY + HOUR], ['returning', t6 - 60_000], ['returned', t6]]),
      past: past(3, t6 - 30 * DAY),
    },
    {
      ...protection(7, 'M', 'paid', 'refunded', t5 - 8 * DAY, t5 - 6 * DAY, 'issued'),
      id: 'RP-B-117090', type: 'bag', size: 'M', merchant: '青柠超市', item: '生鲜食品', status: 'cleaning', cycle: 6, deliveredAt: t5 - 6 * DAY, stationId: 's14',
      events: events([['shipped', t5 - 8 * DAY], ['delivered', t5 - 6 * DAY], ['pending', t5 - 6 * DAY + HOUR], ['returning', t5 - 60_000], ['returned', t5], ['cleaning', t5 + 2 * DAY]]),
      past: past(6, t5 - 30 * DAY),
    },
    {
      ...protection(8, 'M', 'credit_free', 'waived', t4 - 7 * DAY, t4 - 5 * DAY, 'issued'),
      id: 'RP-B-238120', type: 'bag', size: 'M', merchant: '栖木咖啡', item: '咖啡豆', status: 'ready', cycle: 2, deliveredAt: t4 - 5 * DAY, stationId: 's02',
      events: events([['shipped', t4 - 7 * DAY], ['delivered', t4 - 5 * DAY], ['pending', t4 - 5 * DAY + HOUR], ['returning', t4 - 60_000], ['returned', t4], ['cleaning', t4 + 2 * DAY], ['ready', t4 + 6 * DAY]]),
      past: past(2, t4 - 30 * DAY),
    },
  ]

  const depositLedger: DepositTransaction[] = []
  const addDeposit = (entry: Omit<DepositTransaction, 'id'>) => {
    depositLedger.push({ ...entry, id: `DP${String(depositLedger.length + 1).padStart(5, '0')}` })
  }
  for (const pkg of packages.filter((item) => item.depositMode === 'paid')) {
    addDeposit({ key: `freeze:${pkg.orderId}`, pkgId: pkg.id, orderId: pkg.orderId, type: 'freeze', amount: pkg.depositAmount, status: 'completed', at: pkg.shippedAt, note: '模拟押金已冻结' })
    if (pkg.depositStatus === 'refund_pending' || pkg.depositStatus === 'refunded') {
      const returnedAt = [...pkg.events].reverse().find((event) => event.status === 'returned')?.at ?? pkg.events.at(-1)!.at
      addDeposit({
        key: `refund:${pkg.orderId}`,
        pkgId: pkg.id,
        orderId: pkg.orderId,
        type: 'refund',
        amount: pkg.depositAmount,
        status: pkg.depositStatus === 'refunded' ? 'completed' : 'pending',
        at: returnedAt,
        note: pkg.depositStatus === 'refunded' ? '已模拟原路退回' : '网点核验通过，等待模拟退款',
      })
    }
  }

  const notices: Notice[] = [
    { id: 'N0006', kind: 'deposit', title: '押金退款处理中', body: `包装 RP-B-239544 已完成归还，¥${BAG_DEPOSIT.L} 押金正在模拟原路退回。`, at: t6 + 10 * 60_000, read: false, to: '/deposit' },
    { id: 'N0005', kind: 'return', title: '包装已进入人工核实', body: 'RP-B-118205 已超过宽限期。请尽快归还，或对遗失、损坏、网点拒收等情况提交申诉；普通逾期不会直接认定为恶意失信。', at: now - HOUR, read: false, to: '/packages/RP-B-118205' },
    { id: 'N0004', kind: 'coupon', title: '优惠券即将到期', body: `「全场 9 折券」将在 ${Math.max(1, Math.ceil((M + 21 * DAY - now) / DAY))} 天后到期，记得使用。`, at: now - 5 * HOUR, read: false, to: '/coupons' },
    { id: 'N0003', kind: 'return', title: '归还成功', body: `包装 RP-B-239544 已确认归还，获得 ${returns[5].points} 积分。`, at: t6, read: false, to: '/packages/RP-B-239544' },
    { id: 'N0002', kind: 'activity', title: '新年循环季已开启', body: '活动期内归还满 2 件，额外获得 60 积分。', at: M - 6 * DAY, read: true, to: '/challenge/season' },
    { id: 'N0001', kind: 'system', title: '欢迎加入续途', body: '100 欢迎积分已到账。收到循环包装后，扫码即可开始归还。', at: t1 - 3 * DAY, read: true, to: '/points' },
  ]

  return {
    version: 3,
    seededAt: now,
    onboarded: false,
    user: { name: '林夏', phone: '138****2046', community: '梧桐里', city: '上海', joinedAt: t1 - 3 * DAY, accountStatus: 'normal' },
    locationGranted: null,
    favorites: ['s01'],
    packages,
    stationState: structuredClone(INITIAL_STATION_STATE),
    ledger,
    returns,
    coupons,
    stock: { ...INITIAL_STOCK },
    notices,
    appeals: [],
    depositLedger,
    invited: ['f01'],
    failNextVerify: false,
    prefs: { notifyReturn: true, notifyPoints: true, notifyActivity: true, notifyCoupon: true },
    feedback: [],
  }
}

function protection(
  index: number,
  size: BagSize,
  depositMode: DepositMode,
  depositStatus: DepositStatus,
  shippedAt: number,
  deliveredAt: number | null,
  pointsStatus: Pkg['pointsStatus'] = 'pending',
) {
  const returnDueAt = returnDeadline(deliveredAt)
  return {
    orderId: `RO${String(index).padStart(6, '0')}`,
    shippedAt,
    returnDueAt,
    graceUntil: graceDeadline(returnDueAt),
    depositMode,
    depositAmount: BAG_DEPOSIT[size],
    depositStatus,
    pointsStatus,
  }
}
