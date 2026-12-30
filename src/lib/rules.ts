// Single source of truth for points, tiers and impact maths.
// Everything here is pure so it can be unit-tested and replayed for seed data.

/** 续途只有循环袋一种包装（没有循环箱）。保留这个类型是为了让包装记录的结构不变。 */
export type PkgType = 'bag'
export type LedgerSource = 'return' | 'ontime' | 'streak' | 'tier' | 'task' | 'invite' | 'welcome' | 'redeem'

export interface LedgerEntry {
  id: string
  /** unique business key — a second entry with the same key is rejected */
  key: string
  source: LedgerSource
  title: string
  /** signed: positive = earned, negative = spent */
  points: number
  at: number
  ref?: string
}

export interface ReturnRecord {
  /** cycle id, e.g. RP-B-240817-C4 — one record per package cycle */
  id: string
  pkgId: string
  type: PkgType
  stationId: string
  stationName: string
  at: number
  onTime: boolean
  points: number
  breakdown: { label: string; points: number; source: LedgerSource }[]
  wasteG: number
  co2G: number
}

export const DAY = 86_400_000

export const POINTS = {
  base: { bag: 50 } as Record<PkgType, number>,
  onTime: 10,
  onTimeDays: 7,
  streak: [
    { weeks: 2, points: 10 },
    { weeks: 4, points: 30 },
    { weeks: 8, points: 80 },
  ],
  invite: 100,
  welcome: 100,
}

export type TierId = 'starter' | 'explorer' | 'champion'
export const TIERS: { id: TierId; name: string; zh: string; min: number; bonus: number; perks: string[] }[] = [
  { id: 'starter', name: 'Green Starter', zh: '新芽会员', min: 0, bonus: 0, perks: ['归还获得基础积分', '参与每周环保挑战'] },
  { id: 'explorer', name: 'Green Explorer', zh: '探索会员', min: 5, bonus: 5, perks: ['每次归还额外 +5 积分', '解锁探索会员专属兑换'] },
  { id: 'champion', name: 'Green Champion', zh: '先锋会员', min: 20, bonus: 10, perks: ['每次归还额外 +10 积分', '解锁全部专属兑换', '限量商品优先兑换'] },
]

/** Tier depends on lifetime returns, never on balance — spending cannot demote. */
export function tierFor(totalReturns: number) {
  let t = TIERS[0]
  for (const tier of TIERS) if (totalReturns >= tier.min) t = tier
  return t
}
export function nextTier(totalReturns: number) {
  return TIERS.find((t) => t.min > totalReturns) ?? null
}
export function tierRank(id: TierId) {
  return TIERS.findIndex((t) => t.id === id)
}

/**
 * DEMO coefficients. Placeholders until real life-cycle-assessment data exists.
 * wasteG: weight of the single-use packaging one reuse replaces.
 * co2G:   estimated net CO2e avoided by one reuse.
 */
export const IMPACT = {
  wasteG: { bag: 30 } as Record<PkgType, number>,
  co2G: { bag: 65 } as Record<PkgType, number>,
}

export function balanceOf(ledger: LedgerEntry[]) {
  return ledger.reduce((s, e) => s + e.points, 0)
}

/** Append with the two invariants: unique key, balance never below zero. */
export function appendLedger(
  ledger: LedgerEntry[],
  entry: Omit<LedgerEntry, 'id'>,
): { ledger: LedgerEntry[]; ok: boolean; reason?: 'duplicate' | 'insufficient' | 'invalid' } {
  if (!Number.isInteger(entry.points) || entry.points === 0) return { ledger, ok: false, reason: 'invalid' }
  if (ledger.some((e) => e.key === entry.key)) return { ledger, ok: false, reason: 'duplicate' }
  if (balanceOf(ledger) + entry.points < 0) return { ledger, ok: false, reason: 'insufficient' }
  const id = `L${String(ledger.length + 1).padStart(4, '0')}`
  return { ledger: [...ledger, { ...entry, id }], ok: true }
}

/** Monday 00:00 local time of the week containing ts. */
export function weekStart(ts: number) {
  const d = new Date(ts)
  d.setHours(0, 0, 0, 0)
  const dow = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - dow)
  return d.getTime()
}
export function weekKey(ts: number) {
  const d = new Date(weekStart(ts))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function prevWeek(ws: number) {
  // step back via the calendar so DST shifts cannot skew the key
  return weekStart(ws - 3 * DAY)
}

/** Consecutive weeks with >= 1 return, ending this week or last week. */
export function streakOf(returnTimes: number[], now: number): { weeks: number; startKey: string | null } {
  const weeks = new Set(returnTimes.map(weekKey))
  let cursor = weekStart(now)
  if (!weeks.has(weekKey(cursor))) cursor = prevWeek(cursor)
  if (!weeks.has(weekKey(cursor))) return { weeks: 0, startKey: null }
  let n = 0
  let start = cursor
  while (weeks.has(weekKey(cursor))) {
    n += 1
    start = cursor
    cursor = prevWeek(cursor)
  }
  return { weeks: n, startKey: weekKey(start) }
}

export interface ReturnInput {
  cycleId: string
  pkgId: string
  type: PkgType
  deliveredAt: number
  stationId: string
  stationName: string
  at: number
}

/**
 * Settle one confirmed return: writes ledger entries + the return record.
 * Idempotent per cycleId — settling the same cycle twice changes nothing.
 */
export function settleReturn(
  ledger: LedgerEntry[],
  returns: ReturnRecord[],
  input: ReturnInput,
): { ledger: LedgerEntry[]; returns: ReturnRecord[]; record: ReturnRecord | null } {
  if (returns.some((r) => r.id === input.cycleId)) return { ledger, returns, record: null }

  const tier = tierFor(returns.length)
  const onTime = input.at - input.deliveredAt <= POINTS.onTimeDays * DAY
  const breakdown: ReturnRecord['breakdown'] = []
  let next = ledger

  const add = (key: string, source: LedgerSource, title: string, label: string, points: number) => {
    const res = appendLedger(next, { key, source, title, points, at: input.at, ref: input.cycleId })
    if (res.ok) {
      next = res.ledger
      breakdown.push({ label, points, source })
    }
  }

  const typeName = '循环袋'
  add(`return:${input.cycleId}`, 'return', `归还${typeName} ${input.pkgId}`, `基础归还 · ${typeName}`, POINTS.base[input.type])
  if (onTime) add(`ontime:${input.cycleId}`, 'ontime', '按时归还奖励', `${POINTS.onTimeDays} 天内按时归还`, POINTS.onTime)
  if (tier.bonus > 0) add(`tier:${input.cycleId}`, 'tier', `${tier.name} 等级加成`, `${tier.name} 加成`, tier.bonus)

  const times = [...returns.map((r) => r.at), input.at]
  const streak = streakOf(times, input.at)
  for (const m of POINTS.streak) {
    if (streak.weeks >= m.weeks && streak.startKey) {
      add(`streak:${m.weeks}:${streak.startKey}`, 'streak', `连续 ${m.weeks} 周归还奖励`, `连续 ${m.weeks} 周归还`, m.points)
    }
  }

  const record: ReturnRecord = {
    id: input.cycleId,
    pkgId: input.pkgId,
    type: input.type,
    stationId: input.stationId,
    stationName: input.stationName,
    at: input.at,
    onTime,
    points: breakdown.reduce((s, b) => s + b.points, 0),
    breakdown,
    wasteG: IMPACT.wasteG[input.type],
    co2G: IMPACT.co2G[input.type],
  }
  return { ledger: next, returns: [...returns, record], record }
}

export function impactOf(returns: ReturnRecord[]) {
  return {
    count: returns.length,
    wasteG: returns.reduce((s, r) => s + r.wasteG, 0),
    co2G: returns.reduce((s, r) => s + r.co2G, 0),
  }
}
