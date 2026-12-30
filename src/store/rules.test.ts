import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { appendLedger, balanceOf, settleReturn, streakOf, tierFor, weekStart, DAY, POINTS } from '../lib/rules'
import { buildSeed } from './seed'

// in-memory localStorage so the persisted store can load under Node
const mem = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) },
})

type StoreMod = typeof import('./useStore')
let mod: StoreMod
const S = () => mod.useStore.getState()
const bal = () => balanceOf(S().ledger)

beforeAll(async () => {
  mod = await import('./useStore')
})
beforeEach(() => S().reset())

describe('ledger invariants', () => {
  it('rejects a duplicate business key', () => {
    const a = appendLedger([], { key: 'k1', source: 'task', title: 't', points: 10, at: 1 })
    const b = appendLedger(a.ledger, { key: 'k1', source: 'task', title: 't', points: 10, at: 2 })
    expect(a.ok).toBe(true)
    expect(b).toMatchObject({ ok: false, reason: 'duplicate' })
    expect(balanceOf(b.ledger)).toBe(10)
  })
  it('never lets the balance go below zero', () => {
    const a = appendLedger([], { key: 'k1', source: 'task', title: 't', points: 10, at: 1 })
    const b = appendLedger(a.ledger, { key: 'k2', source: 'redeem', title: 't', points: -11, at: 2 })
    expect(b).toMatchObject({ ok: false, reason: 'insufficient' })
    expect(appendLedger(a.ledger, { key: 'k3', source: 'redeem', title: 't', points: -10, at: 2 }).ok).toBe(true)
  })
  it('rejects zero and fractional amounts', () => {
    expect(appendLedger([], { key: 'a', source: 'task', title: 't', points: 0, at: 1 }).ok).toBe(false)
    expect(appendLedger([], { key: 'b', source: 'task', title: 't', points: 1.5, at: 1 }).ok).toBe(false)
  })
})

describe('seed data', () => {
  const seed = buildSeed(Date.now())
  it('balance equals the ledger sum and was never negative', () => {
    let run = 0
    for (const e of seed.ledger) {
      run += e.points
      expect(run).toBeGreaterThanOrEqual(0)
    }
    expect(run).toBe(balanceOf(seed.ledger))
    expect(run).toBe(195)
  })
  it('has unique ledger keys and one return per cycle', () => {
    expect(new Set(seed.ledger.map((e) => e.key)).size).toBe(seed.ledger.length)
    expect(new Set(seed.returns.map((r) => r.id)).size).toBe(seed.returns.length)
  })
  it('covers all seven package states', () => {
    expect(new Set(seed.packages.map((p) => p.status)).size).toBe(7)
  })
  it('starts as Green Explorer on a 3-week streak', () => {
    expect(tierFor(seed.returns.length).id).toBe('explorer')
    expect(streakOf(seed.returns.map((r) => r.at), Date.now()).weeks).toBe(3)
  })
})

describe('settleReturn', () => {
  it('is idempotent per cycle', () => {
    const seed = buildSeed(Date.now())
    const input = { cycleId: 'X-C1', pkgId: 'X', type: 'bag' as const, deliveredAt: Date.now() - DAY, stationId: 's01', stationName: 'n', at: Date.now() }
    const a = settleReturn(seed.ledger, seed.returns, input)
    const b = settleReturn(a.ledger, a.returns, input)
    expect(a.record).not.toBeNull()
    expect(b.record).toBeNull()
    expect(balanceOf(b.ledger)).toBe(balanceOf(a.ledger))
  })
  it('pays base + on-time + tier + 4-week streak for the next return', () => {
    const seed = buildSeed(Date.now())
    const now = Date.now()
    const { record } = settleReturn(seed.ledger, seed.returns, { cycleId: 'X-C1', pkgId: 'X', type: 'bag', deliveredAt: now - 2 * DAY, stationId: 's01', stationName: 'n', at: now })
    expect(record!.breakdown.map((b) => b.points)).toEqual([POINTS.base.bag, POINTS.onTime, 5, 30])
    expect(record!.points).toBe(95)
  })
  it('drops the on-time bonus after 7 days', () => {
    const now = Date.now()
    const { record } = settleReturn([], [], { cycleId: 'X-C1', pkgId: 'X', type: 'bag', deliveredAt: now - 9 * DAY, stationId: 's01', stationName: 'n', at: now })
    expect(record!.onTime).toBe(false)
    expect(record!.points).toBe(POINTS.base.bag)
  })
  it('counts consecutive weeks only', () => {
    const w = weekStart(Date.now())
    expect(streakOf([w + DAY, w - 6 * DAY, w - 20 * DAY], Date.now()).weeks).toBe(2)
    expect(streakOf([w - 20 * DAY], Date.now()).weeks).toBe(0)
  })
})

describe('two-step return', () => {
  const PKG = 'RP-B-240817'
  it('cannot be verified before the station hand-over', () => {
    const before = bal()
    expect(S().verifyReturn(PKG)).toMatchObject({ ok: false, reason: 'state' })
    expect(S().packages.find((p) => p.id === PKG)!.status).toBe('pending')
    expect(bal()).toBe(before)
  })
  it('hand-over alone moves to Returning and pays nothing', () => {
    const before = bal()
    expect(S().submitHandover(PKG, 's01', 'scan').ok).toBe(true)
    expect(S().packages.find((p) => p.id === PKG)!.status).toBe('returning')
    expect(bal()).toBe(before)
  })
  it('pays exactly once after verification', () => {
    const before = bal()
    S().submitHandover(PKG, 's01', 'scan')
    const res = S().verifyReturn(PKG)
    expect(res.ok).toBe(true)
    expect(bal()).toBe(before + 95)
    expect(S().verifyReturn(PKG).ok).toBe(false)
    expect(S().submitHandover(PKG, 's01', 'scan').ok).toBe(false)
    expect(bal()).toBe(before + 95)
    expect(S().packages.find((p) => p.id === PKG)!.status).toBe('returned')
  })
  it('refuses full and closed stations', () => {
    expect(S().submitHandover(PKG, 's06', 'scan')).toMatchObject({ ok: false, reason: 'station' }) // full
    expect(S().submitHandover(PKG, 's08', 'scan')).toMatchObject({ ok: false, reason: 'station' }) // closed
  })
  it('a rejected verification restores Pending Return with no points', () => {
    const before = bal()
    S().setFailNextVerify(true)
    S().submitHandover(PKG, 's01', 'staff')
    expect(S().verifyReturn(PKG)).toMatchObject({ ok: false, reason: 'rejected' })
    expect(S().packages.find((p) => p.id === PKG)!.status).toBe('pending')
    expect(bal()).toBe(before)
    expect(S().failNextVerify).toBe(false)
  })
  it('fills the station as packages arrive', () => {
    const used = S().stationState.s01.used
    S().submitHandover(PKG, 's01', 'scan')
    S().verifyReturn(PKG)
    expect(S().stationState.s01.used).toBe(used + 1)
  })
  it('the demo console cannot skip the return flow', () => {
    S().advancePackage(PKG)
    expect(S().packages.find((p) => p.id === PKG)!.status).toBe('pending')
  })
  it('a package re-entering the loop gets a new cycle id and can be paid again', () => {
    S().submitHandover(PKG, 's01', 'scan')
    S().verifyReturn(PKG)
    for (let i = 0; i < 5; i++) S().advancePackage(PKG) // cleaning, ready, shipped, delivered, pending
    const p = S().packages.find((x) => x.id === PKG)!
    expect(p.status).toBe('pending')
    expect(p.cycle).toBe(5)
    const before = bal()
    S().submitHandover(PKG, 's01', 'scan')
    expect(S().verifyReturn(PKG).ok).toBe(true)
    expect(bal()).toBeGreaterThan(before)
  })
})

describe('deposit and internal credit', () => {
  it('qualifies the seed account from RE:PACK records while tolerating one ordinary overdue return', () => {
    const credit = mod.creditOf(S())
    expect(credit.eligible).toBe(true)
    expect(credit.overdueReturns).toBe(1)
    expect(credit.onTimeRate).toBeGreaterThanOrEqual(0.8)
    expect(mod.depositSummaryOf(S()).exceptions).toBe(1)
  })

  it('starts a paid-deposit refund only after station verification', () => {
    const pkgId = 'RP-B-240102'
    const before = S().depositLedger.length
    expect(S().packages.find((pkg) => pkg.id === pkgId)!.depositStatus).toBe('frozen')
    expect(S().verifyReturn(pkgId).ok).toBe(true)
    expect(S().packages.find((pkg) => pkg.id === pkgId)!.depositStatus).toBe('refund_pending')
    expect(S().depositLedger.length).toBe(before + 1)
    expect(S().depositLedger.at(-1)).toMatchObject({ pkgId, type: 'refund', status: 'pending' })
  })

  it('completes an original-method refund once without changing points', () => {
    const pkgId = 'RP-B-240102'
    S().verifyReturn(pkgId)
    const before = bal()
    expect(S().completeRefund(pkgId)).toBe(true)
    expect(S().completeRefund(pkgId)).toBe(false)
    expect(S().packages.find((pkg) => pkg.id === pkgId)!.depositStatus).toBe('refunded')
    expect(S().depositLedger.find((entry) => entry.pkgId === pkgId && entry.type === 'refund')!.status).toBe('completed')
    expect(bal()).toBe(before)
  })

  it('keeps credit-free returns out of the deposit ledger', () => {
    const pkgId = 'RP-B-240817'
    const before = S().depositLedger.length
    S().submitHandover(pkgId, 's01', 'scan')
    expect(S().verifyReturn(pkgId).ok).toBe(true)
    expect(S().packages.find((pkg) => pkg.id === pkgId)!.depositStatus).toBe('waived')
    expect(S().depositLedger.length).toBe(before)
  })

  it('creates either a credit-free or paid demo order, but never duplicates the same demo checkout', () => {
    const paid = S().createPackageOrder('paid')
    expect(paid.ok).toBe(true)
    if (!paid.ok) return
    expect(S().packages.find((pkg) => pkg.id === paid.pkgId)).toMatchObject({ depositMode: 'paid', depositStatus: 'frozen', orderId: expect.any(String) })
    expect(S().depositLedger.at(-1)).toMatchObject({ pkgId: paid.pkgId, type: 'freeze', status: 'completed', amount: 39 })
    expect(S().createPackageOrder('credit_free')).toMatchObject({ ok: false, reason: 'duplicate' })
  })

  it('creates a bag order in the chosen size, with the deposit for that size', () => {
    const paid = S().createPackageOrder('paid', 'L')
    expect(paid.ok).toBe(true)
    if (!paid.ok) return
    expect(S().packages.find((pkg) => pkg.id === paid.pkgId)).toMatchObject({ type: 'bag', size: 'L', depositMode: 'paid', depositAmount: 49 })
    expect(S().depositLedger.at(-1)).toMatchObject({ pkgId: paid.pkgId, type: 'freeze', amount: 49 })
  })
})

describe('redemption', () => {
  it('deducts once, creates a coupon and lowers stock', () => {
    const before = bal()
    const stock = S().stock.r01
    const res = S().redeem('r01', 'req-1')
    expect(res.ok).toBe(true)
    expect(bal()).toBe(before - 120)
    expect(S().stock.r01).toBe(stock - 1)
    expect(S().redeem('r01', 'req-1')).toMatchObject({ ok: false, reason: 'duplicate' })
    expect(bal()).toBe(before - 120)
  })
  it('refuses when points are short, stock is gone, the limit is hit or the tier is too low', () => {
    expect(S().redeem('r13', 'a')).toMatchObject({ ok: false, reason: 'insufficient' }) // 600 > 195
    expect(S().redeem('r12', 'b')).toMatchObject({ ok: false, reason: 'soldout' })
    expect(S().redeem('r15', 'c')).toMatchObject({ ok: false, reason: 'tier' })
    expect(S().redeem('r04', 'd').ok).toBe(true) // second coffee coupon, limit 2
    expect(S().redeem('r04', 'e')).toMatchObject({ ok: false, reason: 'limit' })
  })
  it('can never drive the balance negative', () => {
    for (let i = 0; i < 20; i++) S().redeem('r05', `loop-${i}`)
    expect(bal()).toBeGreaterThanOrEqual(0)
    expect(bal()).toBeLessThan(80)
  })
})

describe('tasks and invites', () => {
  it('a task cannot be claimed early or twice', () => {
    expect(S().claimTask('weekly-1')).toMatchObject({ ok: false, reason: 'progress' })
    S().submitHandover('RP-B-240817', 's01', 'scan')
    S().verifyReturn('RP-B-240817')
    expect(S().claimTask('weekly-1')).toMatchObject({ ok: true, points: 30 })
    expect(S().claimTask('weekly-1')).toMatchObject({ ok: false, reason: 'duplicate' })
  })
  it('an invite reward is credited once per friend', () => {
    const before = bal()
    expect(S().creditInvite('f01')).toBe(false) // already credited in seed
    expect(S().creditInvite('f02')).toBe(true)
    expect(S().creditInvite('f02')).toBe(false)
    expect(bal()).toBe(before + POINTS.invite)
  })
})
