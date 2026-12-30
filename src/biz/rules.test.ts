import { beforeEach, describe, expect, it } from 'vitest'
import { ORDERS, SCAN_BAGS, STOCK, TASKS, TODAY_BASE } from './data'
import {
  advanceBag,
  bindCheck,
  bindableSizes,
  checkSizes,
  costCompare,
  healthScore,
  occLevel,
  qcAdvice,
  settle,
  settleAll,
  taskSummary,
  yuan,
  type BagCondition,
} from './rules'
import { useBiz } from './store'

const good: BagCondition = { cycles: 10, life: 60, scuffs: 0, zipperOk: true, sealOk: true, stained: false }
const ok = <T extends { ok: boolean }>(r: T) => {
  expect(r.ok, JSON.stringify(r)).toBe(true)
  return r
}

describe('选袋校验', () => {
  it('推荐能装下的最小码，装不下的码禁用', () => {
    const r = checkSizes({ volumeL: 11, weightKg: 2.4, restricted: null })
    expect(r.recommended).toBe('M')
    expect(r.sizes.map((x) => x.allowed)).toEqual([true, true])
    expect(r.sizes[1].note).toBe('可用，偏大')
    const blanket = checkSizes({ volumeL: 26, weightKg: 2.1, restricted: null })
    expect(blanket.recommended).toBe('L')
    expect(blanket.sizes.map((x) => x.allowed)).toEqual([false, true])
    expect(blanket.sizes[0].note).toBe('体积超出 18 L')
  })

  it('体积够但超重时按超重禁用', () => {
    const r = checkSizes({ volumeL: 5, weightKg: 9, restricted: null })
    expect(r.sizes[0]).toMatchObject({ allowed: false, note: '超重 8 kg' })
    expect(r.recommended).toBe('L')
  })

  it('受限品类和超出 L 码的订单整单禁用', () => {
    expect(checkSizes({ volumeL: 6, weightKg: 4.3, restricted: '液体' })).toMatchObject({ banned: '含液体，禁用循环袋', recommended: null })
    const big = checkSizes({ volumeL: 48, weightKg: 6, restricted: null })
    expect(big.banned).toBe('超出 L 码上限，禁用循环袋')
    expect(big.sizes.every((x) => !x.allowed)).toBe(true)
  })

  it('绑袋校验拒绝禁用码、缺货码和非待绑定订单', () => {
    const mug = ORDERS.find((o) => o.id === 'DD1230-0417')!
    const duvet = ORDERS.find((o) => o.id === 'DD1230-0415')!
    expect(bindCheck(duvet, 'M', STOCK).ok).toBe(false)
    expect(bindCheck(mug, 'M', STOCK).ok).toBe(true)
    expect(bindCheck(mug, 'M', { ...STOCK, M: { ...STOCK.M, available: 0 } }).ok).toBe(false)
    expect(bindableSizes(mug, { ...STOCK, M: { ...STOCK.M, available: 0 } })).toEqual(['L'])
    expect(bindCheck(ORDERS.find((o) => o.status === '已绑袋')!, 'M', STOCK).ok).toBe(false)
  })
})

describe('健康分与质检', () => {
  it('健康分在 0–100 之间，损伤越多分越低', () => {
    expect(healthScore(good)).toBe(93)
    expect(healthScore({ ...good, zipperOk: false })).toBe(71)
    expect(healthScore({ cycles: 200, life: 60, scuffs: 9, zipperOk: false, sealOk: false, stained: true })).toBe(0)
  })

  it('良好的袋三种判定都可选，建议继续投放', () => {
    expect(qcAdvice(good)).toMatchObject({ suggest: '继续投放', allowed: { 继续投放: true, 转维修: true, 退役: true } })
  })

  it('拉链或封口损坏不能直接投放', () => {
    const a = qcAdvice({ ...good, zipperOk: false })
    expect(a.allowed.继续投放).toBe(false)
    expect(a.suggest).toBe('转维修')
  })

  it('达到设计寿命只能退役，分数过低不值得维修', () => {
    expect(qcAdvice({ ...good, cycles: 60 }).allowed).toEqual({ 继续投放: false, 转维修: false, 退役: true })
    const worn = SCAN_BAGS.find((b) => b.id === 'XT-M-00000512')!
    expect(qcAdvice(worn)).toMatchObject({ suggest: '退役', allowed: { 继续投放: false, 转维修: false, 退役: true } })
  })

  it('扫码动作不能跳步，质检判定必须是允许的', () => {
    const waiting = SCAN_BAGS.find((b) => b.stage === '待收')!
    expect(advanceBag(waiting, '入库').ok).toBe(false)
    expect(advanceBag(waiting, '质检', '继续投放').ok).toBe(false)
    expect(advanceBag(waiting, '收袋')).toEqual({ ok: true, stage: '已收袋' })
    const stored = SCAN_BAGS.find((b) => b.id === 'XT-M-00000987')!
    expect(advanceBag(stored, '质检').ok).toBe(false)
    expect(advanceBag(stored, '质检', '继续投放').ok).toBe(false)
    expect(advanceBag(stored, '质检', '转维修')).toEqual({ ok: true, stage: '维修中' })
  })
})

describe('结算、任务与网点', () => {
  it('应结 = 基础费 + 合格加成 − 异常扣减', () => {
    expect(settle({ collected: 158, qualified: 149, anomalies: 2 })).toEqual({ base: 12640, bonus: 2980, deduct: 400, total: 15220 })
    const all = settleAll([
      { date: 'a', collected: 10, qualified: 8, anomalies: 1 },
      { date: 'b', collected: 5, qualified: 5, anomalies: 0 },
    ])
    expect(all.total).toBe(all.base + all.bonus - all.deduct)
    expect(all.total).toBe(1200 + 260 - 200)
  })

  it('任务汇总只统计未取袋的任务，合并率按任务数算', () => {
    const s = taskSummary(TASKS)
    expect(s).toMatchObject({ pendingBags: 60, estimate: 6000, done: 1, total: 6 })
    expect(s.mergeRate).toBeCloseTo(5 / 6)
  })

  it('占用率超过 85% 告警，满了算已满', () => {
    expect(occLevel(170, 200)).toBe('ok')
    expect(occLevel(172, 200)).toBe('warn')
    expect(occLevel(60, 60)).toBe('full')
  })

  it('成本对比与金额格式', () => {
    const c = costCompare(100)
    expect(c).toMatchObject({ carton: 280, loop: 165, savePerOrder: 115, saveTotal: 11500 })
    expect(yuan(133745)).toBe('¥1,337.45')
    expect(yuan(-400)).toBe('−¥4.00')
  })
})

describe('操作（store）', () => {
  beforeEach(() => useBiz.getState().reset())
  const st = () => useBiz.getState()

  it('绑袋扣减可用库存且同一订单不能绑两次', () => {
    ok(st().bind('DD1230-0417', 'M'))
    const o = st().orders.find((x) => x.id === 'DD1230-0417')!
    expect(o).toMatchObject({ status: '已绑袋', size: 'M', bagId: 'XT-M-00001232' })
    expect(st().stock.M).toMatchObject({ available: 73, inUse: 191 })
    expect(st().boundNow).toBe(1)
    expect(st().bind('DD1230-0417', 'M').ok).toBe(false)
    expect(st().stock.M.available).toBe(73)
  })

  it('禁用订单绑不了，库存不变', () => {
    expect(st().bind('DD1230-0412', 'M').ok).toBe(false)
    expect(st().bind('DD1230-0415', 'M').ok).toBe(false)
    expect(st().stock.M.available).toBe(STOCK.M.available)
  })

  it('L 码绑完库存后不能再绑', () => {
    useBiz.setState({ stock: { ...st().stock, L: { ...st().stock.L, available: 1 } } })
    ok(st().bind('DD1230-0415', 'L'))
    expect(st().stock.L.available).toBe(0)
    useBiz.setState({ orders: st().orders.map((o) => (o.id === 'DD1230-0417' ? { ...o, volumeL: 30 } : o)) })
    expect(st().bind('DD1230-0417', 'L').ok).toBe(false)
  })

  it('补货到货只入库一次', () => {
    ok(st().receiveReplenish('BH-1229-01'))
    expect(st().stock.M.available).toBe(114)
    expect(st().stock.L.available).toBe(23)
    expect(st().receiveReplenish('BH-1229-01').ok).toBe(false)
    expect(st().stock.M.available).toBe(114)
    expect(st().requestReplenish({ M: 0, L: 0 }).ok).toBe(false)
    ok(st().requestReplenish({ M: 10, L: 0 }))
    expect(st().replenish[0]).toMatchObject({ id: 'BH-1230-01', status: '配送中' })
  })

  it('上门回收申请生成一条快递任务，且只能申请一次', () => {
    ok(st().requestPickup('r1'))
    const task = st().tasks.at(-1)!
    expect(task.fromMerchant).toBe(true)
    expect(task.bags.M + task.bags.L).toBe(34)
    expect(st().requestPickup('r1').ok).toBe(false)
    expect(st().tasks).toHaveLength(TASKS.length + 1)
  })

  it('任务要先接单再取袋，回收量只计一次', () => {
    expect(st().completeTask('RW-1230-02').ok).toBe(false)
    ok(st().acceptTask('RW-1230-02'))
    ok(st().completeTask('RW-1230-02'))
    expect(st().todayExtra.collected).toBe(12)
    expect(st().completeTask('RW-1230-02').ok).toBe(false)
    expect(st().todayExtra.collected).toBe(12)
  })

  it('扫码只识别，确认后才改阶段并计入今日结算', () => {
    ok(st().scan())
    const id = st().scanned!
    expect(st().bags.find((b) => b.id === id)!.stage).toBe('待收')
    ok(st().confirmScan())
    expect(st().bags.find((b) => b.id === id)!.stage).toBe('已收袋')
    expect(st().todayExtra).toEqual({ collected: 1, qualified: 0 })
    expect(st().confirmScan().ok).toBe(false)

    st().setScanAction('质检')
    ok(st().scan())
    expect(st().scanned).toBe('XT-M-00001043')
    expect(st().confirmScan().ok).toBe(false)
    ok(st().confirmScan('继续投放'))
    expect(st().todayExtra.qualified).toBe(1)
    const today = settle({ ...TODAY_BASE, collected: TODAY_BASE.collected + 1, qualified: TODAY_BASE.qualified + 1 })
    expect(today.total).toBe(16 * 80 + 10 * 20)
  })

  it('没有对应阶段的袋时扫码失败', () => {
    st().setScanAction('入库')
    ok(st().scan())
    ok(st().confirmScan())
    ok(st().scan())
    ok(st().confirmScan())
    expect(st().scan().ok).toBe(false)
  })

  it('清运：指派一次，完成后占用下降', () => {
    ok(st().dispatchStation('w2'))
    expect(st().dispatchStation('w2').ok).toBe(false)
    ok(st().finishDispatch('w2'))
    expect(st().stations.find((x) => x.id === 'w2')).toMatchObject({ used: 9, dispatch: null })
    expect(st().finishDispatch('w2').ok).toBe(false)
  })
})
