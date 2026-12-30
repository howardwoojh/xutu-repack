import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DAY, POINTS, appendLedger, balanceOf, impactOf, nextTier, settleReturn, streakOf, tierFor, tierRank, weekKey, weekStart, type ReturnRecord } from '../lib/rules'
import { BAG_DEPOSIT, creditSnapshot, effectiveDepositStatus, graceDeadline, returnDeadline, type BagSize, type DepositMode } from '../lib/deposit'
import { STATIONS, statusOf, stationById } from '../data/stations'
import { rewardById } from '../data/rewards'
import { INVITEES, TEAM } from '../data/platform'
import { buildSeed, couponCode } from './seed'
import { cycleId, type Appeal, type Coupon, type DepositTransaction, type Notice, type Pkg, type PkgStatus, type State } from './types'

export type Fail<R extends string> = { ok: false; reason: R }

interface Actions {
  completeOnboarding: () => void
  setLocation: (granted: boolean) => void
  toggleFavorite: (stationId: string) => void
  updateUser: (patch: Partial<State['user']>) => void
  setPref: (key: keyof State['prefs'], value: boolean) => void

  /** Delivered -> Pending Return, once the user has unpacked. */
  startReturn: (pkgId: string) => void
  /** Step 1 of 2 at the station: hand over. Never awards points. */
  submitHandover: (pkgId: string, stationId: string, method: 'scan' | 'staff') => { ok: true } | Fail<'state' | 'station' | 'type'>
  /** Step 2 of 2: system verification. The only place return points are issued. */
  verifyReturn: (pkgId: string) => { ok: true; record: ReturnRecord } | Fail<'state' | 'rejected' | 'duplicate'>
  /** Demo console: move a package to its next lifecycle state. */
  advancePackage: (pkgId: string) => void
  /** Demo checkout: create one packaging order using internal credit-free or a simulated deposit. */
  createPackageOrder: (mode: DepositMode, size?: BagSize) => { ok: true; pkgId: string } | Fail<'credit' | 'duplicate'>
  /** Demo refund rail: complete an already-started original-method refund. */
  completeRefund: (pkgId: string) => boolean

  redeem: (rewardId: string, requestId: string) => { ok: true; couponId: string } | Fail<'insufficient' | 'soldout' | 'limit' | 'tier' | 'duplicate' | 'unknown'>
  useCoupon: (couponId: string) => void
  claimTask: (taskId: string) => { ok: true; points: number } | Fail<'progress' | 'duplicate'>
  creditInvite: (friendId: string) => boolean

  submitAppeal: (pkgId: string, reason: string, detail: string) => string
  sendFeedback: (text: string) => void
  markRead: (id: string) => void
  markAllRead: () => void

  setStation: (id: string, patch: Partial<{ used: number; closed: boolean }>) => void
  setFailNextVerify: (v: boolean) => void
  reset: () => void
}

export type Store = State & Actions

const notice = (list: Notice[], n: Omit<Notice, 'id' | 'read'>): Notice[] => [
  { ...n, id: `N${String(list.length + 1).padStart(4, '0')}`, read: false },
  ...list,
]

const patchPkg = (pkgs: Pkg[], id: string, fn: (p: Pkg) => Pkg) => pkgs.map((p) => (p.id === id ? fn(p) : p))
const pushEvent = (p: Pkg, status: PkgStatus, at: number, note?: string): Pkg => ({ ...p, status, events: [...p.events, { status, at, note }] })
const appendDeposit = (list: DepositTransaction[], entry: Omit<DepositTransaction, 'id'>) =>
  list.some((item) => item.key === entry.key)
    ? list
    : [...list, { ...entry, id: `DP${String(list.length + 1).padStart(5, '0')}` }]

export const useStore = create<Store>()(
  persist(
    (set, get) => ({
      ...buildSeed(Date.now()),

      completeOnboarding: () => set({ onboarded: true }),
      setLocation: (granted) => set({ locationGranted: granted }),
      toggleFavorite: (id) => set((s) => ({ favorites: s.favorites.includes(id) ? s.favorites.filter((x) => x !== id) : [...s.favorites, id] })),
      updateUser: (patch) => set((s) => ({ user: { ...s.user, ...patch } })),
      setPref: (key, value) => set((s) => ({ prefs: { ...s.prefs, [key]: value } })),

      startReturn: (pkgId) =>
        set((s) => ({
          packages: patchPkg(s.packages, pkgId, (p) => (p.status === 'delivered' ? pushEvent(p, 'pending', Date.now()) : p)),
        })),

      submitHandover: (pkgId, stationId, method) => {
        const s = get()
        const pkg = s.packages.find((p) => p.id === pkgId)
        const station = stationById(stationId)
        if (!pkg || pkg.status !== 'pending') return { ok: false, reason: 'state' }
        if (!station) return { ok: false, reason: 'station' }
        const st = statusOf(station.capacity, s.stationState[stationId])
        if (st === 'full' || st === 'closed') return { ok: false, reason: 'station' }
        if (!station.accepts.includes(pkg.type)) return { ok: false, reason: 'type' }
        const note = method === 'scan' ? `已扫描网点码 · ${station.name}` : `工作人员已确认收件 · ${station.name}`
        set({ packages: patchPkg(s.packages, pkgId, (p) => ({ ...pushEvent(p, 'returning', Date.now(), note), stationId })) })
        return { ok: true }
      },

      verifyReturn: (pkgId) => {
        const s = get()
        const pkg = s.packages.find((p) => p.id === pkgId)
        if (!pkg || pkg.status !== 'returning' || !pkg.stationId || pkg.deliveredAt == null) return { ok: false, reason: 'state' }
        const now = Date.now()
        const station = stationById(pkg.stationId)!

        if (s.failNextVerify) {
          set({
            failNextVerify: false,
            packages: patchPkg(s.packages, pkgId, (p) => ({ ...pushEvent(p, 'pending', now, '核验未通过：网点未登记到该包装'), stationId: undefined })),
            notices: notice(s.notices, { kind: 'return', title: '归还核验未通过', body: `包装 ${pkgId} 未在网点登记到，可重新归还或提交申诉。`, at: now, to: `/packages/${pkgId}` }),
          })
          return { ok: false, reason: 'rejected' }
        }

        const res = settleReturn(s.ledger, s.returns, {
          cycleId: cycleId(pkg),
          pkgId,
          type: pkg.type,
          deliveredAt: pkg.deliveredAt,
          stationId: station.id,
          stationName: station.name,
          at: now,
        })
        if (!res.record) return { ok: false, reason: 'duplicate' }
        const st = s.stationState[station.id] ?? { used: 0, closed: false }
        const refundPending = pkg.depositMode === 'paid' && pkg.depositStatus === 'frozen'
        const nextLedger = refundPending
          ? appendDeposit(s.depositLedger, {
              key: `refund:${pkg.orderId}`,
              pkgId: pkg.id,
              orderId: pkg.orderId,
              type: 'refund',
              amount: pkg.depositAmount,
              status: 'pending',
              at: now,
              note: '网点核验通过，等待模拟原路退款',
            })
          : s.depositLedger
        const returnNotice = notice(s.notices, { kind: 'return', title: '归还成功', body: `包装 ${pkgId} 已确认归还，获得 ${res.record.points} 积分。`, at: now, to: `/packages/${pkgId}` })
        const notices = refundPending
          ? notice(returnNotice, { kind: 'deposit', title: '押金退款已启动', body: `¥${pkg.depositAmount} 押金正在模拟原路退回，积分与押金分别记账。`, at: now, to: '/deposit' })
          : returnNotice
        set({
          ledger: res.ledger,
          returns: res.returns,
          depositLedger: nextLedger,
          packages: patchPkg(s.packages, pkgId, (p) => ({
            ...pushEvent(p, 'returned', now, `核验通过 · ${station.name}`),
            pointsStatus: 'issued',
            depositStatus: refundPending ? 'refund_pending' : p.depositStatus,
          })),
          stationState: { ...s.stationState, [station.id]: { ...st, used: Math.min(station.capacity, st.used + 1) } },
          notices,
        })
        return { ok: true, record: res.record }
      },

      advancePackage: (pkgId) =>
        set((s) => ({
          packages: patchPkg(s.packages, pkgId, (p) => {
            const now = Date.now()
            switch (p.status) {
              case 'shipped':
                return { ...pushEvent(p, 'delivered', now), deliveredAt: now, returnDueAt: returnDeadline(now), graceUntil: graceDeadline(returnDeadline(now)) }
              case 'delivered':
                return pushEvent(p, 'pending', now)
              case 'returned':
                return pushEvent(p, 'cleaning', now)
              case 'cleaning':
                return pushEvent(p, 'ready', now)
              case 'ready': {
                const lastReturn = p.events.find((e) => e.status === 'returned')?.at ?? now
                return {
                  ...p,
                  orderId: `RO${String(s.packages.length + p.cycle + 1).padStart(6, '0')}`,
                  status: 'shipped',
                  cycle: p.cycle + 1,
                  shippedAt: now,
                  deliveredAt: null,
                  returnDueAt: null,
                  graceUntil: null,
                  stationId: undefined,
                  depositMode: 'credit_free',
                  depositAmount: BAG_DEPOSIT[p.size],
                  depositStatus: 'waived',
                  pointsStatus: 'pending',
                  past: [{ cycle: p.cycle, returnedAt: lastReturn }, ...p.past],
                  events: [{ status: 'shipped', at: now, note: '演示：新一轮循环已按平台免押方式分配给你' }],
                }
              }
              default:
                return p // pending / returning only move through the real return flow
            }
          }),
        })),

      createPackageOrder: (mode, size = 'M') => {
        const s = get()
        const credit = creditOf(s)
        if (mode === 'credit_free' && !credit.eligible) return { ok: false, reason: 'credit' }
        const existing = s.packages.find((pkg) => pkg.events.some((event) => event.note === '演示订单已创建'))
        if (existing) return { ok: false, reason: 'duplicate' }
        const now = Date.now()
        const seq = s.packages.length + 1
        const pkgId = `RP-B-${241000 + seq}`
        const orderId = `RO${String(seq + 100).padStart(6, '0')}`
        const amount = BAG_DEPOSIT[size]
        const pkg: Pkg = {
          id: pkgId,
          orderId,
          type: 'bag',
          size,
          merchant: '续途演示商家',
          item: '循环包装演示订单',
          status: 'shipped',
          cycle: 1,
          shippedAt: now,
          deliveredAt: null,
          returnDueAt: null,
          graceUntil: null,
          depositMode: mode,
          depositAmount: amount,
          depositStatus: mode === 'credit_free' ? 'waived' : 'frozen',
          pointsStatus: 'pending',
          events: [{ status: 'shipped', at: now, note: '演示订单已创建' }],
          past: [],
        }
        const nextDeposits =
          mode === 'paid'
            ? appendDeposit(s.depositLedger, { key: `freeze:${orderId}`, pkgId, orderId, type: 'freeze', amount, status: 'completed', at: now, note: '模拟押金已冻结' })
            : s.depositLedger
        set({
          packages: [pkg, ...s.packages],
          depositLedger: nextDeposits,
          notices: notice(s.notices, {
            kind: 'deposit',
            title: mode === 'credit_free' ? '免押订单已创建' : '押金订单已创建',
            body: mode === 'credit_free' ? `订单 ${orderId} 已通过续途平台记录免押创建。` : `订单 ${orderId} 已模拟冻结 ¥${amount} 押金。`,
            at: now,
            to: `/packages/${pkgId}`,
          }),
        })
        return { ok: true, pkgId }
      },

      completeRefund: (pkgId) => {
        const s = get()
        const pkg = s.packages.find((item) => item.id === pkgId)
        if (!pkg || pkg.depositStatus !== 'refund_pending') return false
        const now = Date.now()
        set({
          packages: patchPkg(s.packages, pkgId, (item) => ({ ...item, depositStatus: 'refunded' })),
          depositLedger: s.depositLedger.map((entry) =>
            entry.key === `refund:${pkg.orderId}` ? { ...entry, status: 'completed', at: now, note: '已模拟原路退回' } : entry,
          ),
          notices: notice(s.notices, { kind: 'deposit', title: '押金已原路退回', body: `订单 ${pkg.orderId} 的 ¥${pkg.depositAmount} 押金退款已完成（模拟）。`, at: now, to: '/deposit' }),
        })
        return true
      },

      redeem: (rewardId, requestId) => {
        const s = get()
        const r = rewardById(rewardId)
        if (!r) return { ok: false, reason: 'unknown' }
        const key = `redeem:${requestId}`
        if (s.ledger.some((e) => e.key === key)) return { ok: false, reason: 'duplicate' }
        if ((s.stock[rewardId] ?? 0) <= 0) return { ok: false, reason: 'soldout' }
        if (r.tierMin && tierRank(tierFor(s.returns.length).id) < tierRank(r.tierMin)) return { ok: false, reason: 'tier' }
        if (r.limitPerUser && s.coupons.filter((c) => c.rewardId === rewardId).length >= r.limitPerUser) return { ok: false, reason: 'limit' }
        if (balanceOf(s.ledger) < r.cost) return { ok: false, reason: 'insufficient' }

        const now = Date.now()
        const orderId = `RD${String(s.coupons.length + 1).padStart(5, '0')}`
        const res = appendLedger(s.ledger, { key, source: 'redeem', title: `兑换 ${r.title}`, points: -r.cost, at: now, ref: orderId })
        if (!res.ok) return { ok: false, reason: res.reason === 'duplicate' ? 'duplicate' : 'insufficient' }

        const coupon: Coupon = {
          id: `C${String(s.coupons.length + 1).padStart(4, '0')}`,
          rewardId,
          title: r.title,
          merchant: r.merchant,
          cat: r.cat,
          cost: r.cost,
          code: couponCode(`${orderId}-${requestId}`),
          status: r.cat === 'charity' ? 'used' : 'unused',
          redeemedAt: now,
          expiresAt: r.validDays ? now + r.validDays * DAY : null,
          usedAt: r.cat === 'charity' ? now : undefined,
          orderId,
        }
        set({
          ledger: res.ledger,
          coupons: [coupon, ...s.coupons],
          stock: { ...s.stock, [rewardId]: s.stock[rewardId] - 1 },
          notices: notice(s.notices, { kind: 'points', title: '兑换成功', body: `已使用 ${r.cost} 积分兑换「${r.title}」。`, at: now, to: `/coupons/${coupon.id}` }),
        })
        return { ok: true, couponId: coupon.id }
      },

      useCoupon: (couponId) =>
        set((s) => ({
          coupons: s.coupons.map((c) => (c.id === couponId && couponStatus(c) === 'unused' ? { ...c, status: 'used', usedAt: Date.now() } : c)),
        })),

      claimTask: (taskId) => {
        const s = get()
        const now = Date.now()
        const t = tasksOf(s, now).find((x) => x.id === taskId)
        if (!t || t.progress < t.goal) return { ok: false, reason: 'progress' }
        const res = appendLedger(s.ledger, { key: t.key, source: 'task', title: t.ledgerTitle, points: t.reward, at: now })
        if (!res.ok) return { ok: false, reason: 'duplicate' }
        set({ ledger: res.ledger, notices: notice(s.notices, { kind: 'points', title: '任务奖励已到账', body: `「${t.title}」完成，获得 ${t.reward} 积分。`, at: now, to: '/points' }) })
        return { ok: true, points: t.reward }
      },

      creditInvite: (friendId) => {
        const s = get()
        const f = INVITEES.find((x) => x.id === friendId)
        if (!f) return false
        const now = Date.now()
        const res = appendLedger(s.ledger, { key: `invite:${friendId}`, source: 'invite', title: `邀请好友 · ${f.name}完成首次归还`, points: POINTS.invite, at: now })
        if (!res.ok) return false
        set({ ledger: res.ledger, invited: [...s.invited, friendId], notices: notice(s.notices, { kind: 'points', title: '邀请奖励已到账', body: `${f.name}完成了首次归还，你获得 ${POINTS.invite} 积分。`, at: now, to: '/invite' }) })
        return true
      },

      submitAppeal: (pkgId, reason, detail) => {
        const s = get()
        const now = Date.now()
        const appeal: Appeal = { id: `AP${String(s.appeals.length + 1).padStart(4, '0')}`, pkgId, reason, detail, at: now, status: 'submitted' }
        set({
          appeals: [appeal, ...s.appeals],
          notices: notice(s.notices, { kind: 'system', title: '申诉已提交', body: `工单 ${appeal.id} 已受理，原型不会产生真实处理结果。`, at: now, to: `/packages/${pkgId}` }),
        })
        return appeal.id
      },
      sendFeedback: (text) => set((s) => ({ feedback: [{ at: Date.now(), text }, ...s.feedback] })),
      markRead: (id) => set((s) => ({ notices: s.notices.map((x) => (x.id === id ? { ...x, read: true } : x)) })),
      markAllRead: () => set((s) => ({ notices: s.notices.map((x) => ({ ...x, read: true })) })),

      setStation: (id, patch) =>
        set((s) => {
          const station = stationById(id)
          if (!station) return {}
          const cur = s.stationState[id] ?? { used: 0, closed: false }
          const next = { ...cur, ...patch }
          next.used = Math.max(0, Math.min(station.capacity, next.used))
          return { stationState: { ...s.stationState, [id]: next } }
        }),
      setFailNextVerify: (v) => set({ failNextVerify: v }),
      reset: () => set({ ...buildSeed(Date.now()), onboarded: true }),
    }),
    // 版本 3：演示数据改成只有循环袋、只有 M 和 L。旧版本存下的数据里有循环箱，直接换成新的初始数据。
    { name: 'repack-demo-v2', version: 3, migrate: () => buildSeed(Date.now()) },
  ),
)

// ---------- selectors (pure, also used by tests) ----------

export function couponStatus(c: Coupon, now = Date.now()): Coupon['status'] {
  if (c.status === 'unused' && c.expiresAt != null && c.expiresAt < now) return 'expired'
  return c.status
}

export interface Task {
  id: string
  kind: 'weekly' | 'once' | 'season' | 'team'
  title: string
  desc: string
  ledgerTitle: string
  reward: number
  goal: number
  progress: number
  key: string
  claimed: boolean
  endsAt?: number
}

export function tasksOf(s: Pick<State, 'returns' | 'favorites' | 'ledger' | 'seededAt'>, now = Date.now()): Task[] {
  const wk = weekKey(now)
  const ws = weekStart(now)
  const thisWeek = s.returns.filter((r) => r.at >= ws).length
  const epoch = weekStart(s.seededAt)
  const seasonStart = epoch - 7 * DAY
  const seasonEnd = epoch + 21 * DAY
  const teamStart = epoch - 14 * DAY
  const teamEnd = epoch + 14 * DAY
  const inSeason = s.returns.filter((r) => r.at >= seasonStart && r.at < seasonEnd).length
  const mineInTeam = s.returns.filter((r) => r.at >= teamStart && r.at < teamEnd).length
  const teamTotal = TEAM.members.reduce((a, m) => a + m.returns, 0) + mineInTeam

  const defs: Omit<Task, 'claimed'>[] = [
    { id: 'weekly-1', kind: 'weekly', title: '本周归还 1 件', desc: '每周一 00:00 重置', ledgerTitle: '每周挑战 · 本周归还 1 件', reward: 30, goal: 1, progress: thisWeek, key: `task:weekly-1:${wk}`, endsAt: ws + 7 * DAY },
    { id: 'weekly-3', kind: 'weekly', title: '本周归还 3 件', desc: '每周一 00:00 重置', ledgerTitle: '每周挑战 · 本周归还 3 件', reward: 80, goal: 3, progress: thisWeek, key: `task:weekly-3:${wk}`, endsAt: ws + 7 * DAY },
    { id: 'fav-1', kind: 'once', title: '收藏 1 个常用网点', desc: '新手任务，仅可完成一次', ledgerTitle: '新手任务 · 收藏常用网点', reward: 20, goal: 1, progress: s.favorites.length, key: 'task:fav-1:once' },
    { id: 'season', kind: 'season', title: '新年循环季', desc: '活动期内归还满 2 件', ledgerTitle: '限时活动 · 新年循环季', reward: 60, goal: 2, progress: inSeason, key: `task:season:${weekKey(seasonStart)}`, endsAt: seasonEnd },
    { id: 'team', kind: 'team', title: TEAM.name, desc: `本期全队合计归还 ${TEAM.goal} 件`, ledgerTitle: '团队挑战 · 全队达标奖励', reward: TEAM.reward, goal: TEAM.goal, progress: teamTotal, key: `task:team:${weekKey(teamStart)}`, endsAt: teamEnd },
  ]
  const keys = new Set(s.ledger.map((e) => e.key))
  return defs.map((d) => ({ ...d, progress: Math.min(d.progress, d.goal), claimed: keys.has(d.key) }))
}

export function teamMine(s: Pick<State, 'returns' | 'seededAt'>) {
  const epoch = weekStart(s.seededAt)
  return s.returns.filter((r) => r.at >= epoch - 14 * DAY && r.at < epoch + 14 * DAY).length
}

export function summaryOf(s: Pick<State, 'ledger' | 'returns'>, now = Date.now()) {
  const total = s.returns.length
  return {
    balance: balanceOf(s.ledger),
    earned: s.ledger.filter((e) => e.points > 0).reduce((a, e) => a + e.points, 0),
    spent: -s.ledger.filter((e) => e.points < 0).reduce((a, e) => a + e.points, 0),
    tier: tierFor(total),
    next: nextTier(total),
    impact: impactOf(s.returns),
    streak: streakOf(
      s.returns.map((r) => r.at),
      now,
    ),
  }
}

export const useSummary = () => {
  const ledger = useStore((s) => s.ledger)
  const returns = useStore((s) => s.returns)
  return summaryOf({ ledger, returns })
}

export function creditOf(s: Pick<State, 'returns' | 'appeals' | 'user'>) {
  return creditSnapshot(
    s.returns,
    s.appeals.filter((appeal) => appeal.status !== 'resolved').length,
    s.user.accountStatus,
  )
}

export const useCredit = () => {
  const returns = useStore((s) => s.returns)
  const appeals = useStore((s) => s.appeals)
  const accountStatus = useStore((s) => s.user.accountStatus)
  return creditSnapshot(returns, appeals.filter((appeal) => appeal.status !== 'resolved').length, accountStatus)
}

export function depositSummaryOf(s: Pick<State, 'packages' | 'depositLedger'>) {
  return {
    frozen: s.packages.filter((pkg) => effectiveDepositStatus(pkg) === 'frozen').reduce((sum, pkg) => sum + pkg.depositAmount, 0),
    pendingRefund: s.packages.filter((pkg) => pkg.depositStatus === 'refund_pending').reduce((sum, pkg) => sum + pkg.depositAmount, 0),
    refunded: s.depositLedger.filter((entry) => entry.type === 'refund' && entry.status === 'completed').reduce((sum, entry) => sum + entry.amount, 0),
    exceptions: s.packages.filter((pkg) => effectiveDepositStatus(pkg) === 'exception').length,
  }
}

export const useDepositSummary = () => {
  const packages = useStore((s) => s.packages)
  const depositLedger = useStore((s) => s.depositLedger)
  return depositSummaryOf({ packages, depositLedger })
}

export const useStationStatus = () => {
  const stationState = useStore((s) => s.stationState)
  return (id: string) => {
    const st = stationById(id)
    return st ? statusOf(st.capacity, stationState[id]) : 'closed'
  }
}

export const allStations = STATIONS
