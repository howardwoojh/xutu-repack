import { describe, expect, it } from 'vitest'
import {
  DAY,
  STATUSES,
  TRANSITIONS,
  applyTransition,
  bucketLabel,
  cellOf,
  heatLevel,
  heatOf,
  type Pkg,
} from './model'
import { DEMO_NOW, HISTORY_DAYS, buildDataset } from './mock'

const base: Pkg = {
  id: 'XT-B-00001',
  type: 'bag',
  status: '待绑定',
  cycles: 3,
  maxCycles: 30,
  storeId: 'S1',
  stationId: 'T1',
  orderId: null,
  dueAt: null,
  qc: null,
  updatedAt: 1000,
}
const must = (r: ReturnType<typeof applyTransition>) => {
  if (!r.ok) throw new Error(r.reason)
  return r
}

describe('状态流转', () => {
  it('只使用状态字典里的 9 个状态', () => {
    expect(STATUSES).toHaveLength(9)
    for (const t of TRANSITIONS) {
      expect(STATUSES).toContain(t.from)
      expect(STATUSES).toContain(t.to)
    }
  })

  it('寿命终止是终态，其余状态都有出口', () => {
    for (const s of STATUSES) {
      const outs = TRANSITIONS.filter((t) => t.from === s)
      if (s === '寿命终止') expect(outs).toHaveLength(0)
      else expect(outs.length).toBeGreaterThan(0)
    }
  })

  it('拒绝字典外的跳转', () => {
    const r = applyTransition(base, '已归还', { at: 2000, role: 'station' })
    expect(r.ok).toBe(false)
  })

  it('拒绝越权操作，系统流转两种角色都可模拟', () => {
    expect(applyTransition(base, '运输中', { at: 2000, role: 'station', orderId: 'XD' }).ok).toBe(false)
    const shipped = must(applyTransition(base, '运输中', { at: 2000, role: 'merchant', orderId: 'XD1' })).pkg
    expect(applyTransition(shipped, '待归还', { at: 3000, role: 'merchant' }).ok).toBe(true)
    expect(applyTransition(shipped, '待归还', { at: 3000, role: 'station' }).ok).toBe(true)
  })

  it('发出必须绑定订单', () => {
    expect(applyTransition(base, '运输中', { at: 2000, role: 'merchant' }).ok).toBe(false)
  })

  it('签收不等于归还：只有站点确认入站才计一次循环', () => {
    const shipped = must(applyTransition(base, '运输中', { at: 2000, role: 'merchant', orderId: 'XD1' })).pkg
    const signed = must(applyTransition(shipped, '待归还', { at: 3000, role: 'station' })).pkg
    expect(signed.cycles).toBe(3)
    expect(signed.dueAt).toBe(3000 + 7 * DAY)
    expect(applyTransition(signed, '已归还', { at: 4000, role: 'merchant' }).ok).toBe(false)
    const back = must(applyTransition(signed, '已归还', { at: 4000, role: 'station', stationId: 'T4' }))
    expect(back.pkg.cycles).toBe(4)
    expect(back.pkg.stationId).toBe('T4')
    expect(back.event.late).toBe(false)
  })

  it('超过期限的归还标记为逾期', () => {
    const waiting: Pkg = { ...base, status: '待归还', dueAt: 5000 }
    expect(must(applyTransition(waiting, '已归还', { at: 6000, role: 'station' })).event.late).toBe(true)
  })

  it('达到设计寿命后质检只能判定寿命终止', () => {
    const worn: Pkg = { ...base, status: '待质检', cycles: 30 }
    expect(applyTransition(worn, '清洁中', { at: 2000, role: 'station' }).ok).toBe(false)
    expect(applyTransition(worn, '待维修', { at: 2000, role: 'station' }).ok).toBe(false)
    const end = must(applyTransition(worn, '寿命终止', { at: 2000, role: 'station' })).pkg
    expect(end.qc).toBe('报废')
    for (const s of STATUSES) expect(applyTransition(end, s, { at: 3000, role: 'station' }).ok).toBe(false)
  })

  it('领用到店开启新一轮并清空上一轮的订单与质检结论', () => {
    const ready: Pkg = { ...base, status: '可再次投放', orderId: 'XD1', qc: '通过' }
    const next = must(applyTransition(ready, '待绑定', { at: 2000, role: 'merchant' })).pkg
    expect(next.orderId).toBeNull()
    expect(next.qc).toBeNull()
  })

  it('操作时间不能早于上一次流转', () => {
    expect(applyTransition(base, '运输中', { at: 500, role: 'merchant', orderId: 'XD1' }).ok).toBe(false)
  })
})

describe('演示数据', () => {
  const a = buildDataset()

  it('固定种子，结果可复现', () => {
    const b = buildDataset()
    expect(b.packages).toEqual(a.packages)
    expect(b.events.length).toBe(a.events.length)
  })

  it('9 个状态都有样本', () => {
    for (const s of STATUSES) {
      expect(a.packages.filter((p) => p.status === s).length, s).toBeGreaterThanOrEqual(2)
    }
  })

  it('流转记录都在统计周期内、按时间倒序，且每一步合法', () => {
    const legal = new Set(TRANSITIONS.map((t) => `${t.from}>${t.to}`))
    let prev = Infinity
    for (const e of a.events) {
      expect(e.at).toBeLessThanOrEqual(DEMO_NOW)
      expect(e.at).toBeGreaterThanOrEqual(DEMO_NOW - HISTORY_DAYS * DAY)
      expect(e.at).toBeLessThanOrEqual(prev)
      expect(legal.has(`${e.from}>${e.to}`)).toBe(true)
      prev = e.at
    }
  })

  it('每件包装的当前状态与它最后一条记录一致', () => {
    const last = new Map<string, string>()
    for (const e of a.events) if (!last.has(e.pkgId)) last.set(e.pkgId, e.to)
    for (const p of a.packages) {
      const to = last.get(p.id)
      if (to) expect(p.status).toBe(to)
      expect(p.cycles).toBeLessThanOrEqual(p.maxCycles)
      expect(p.cycles).toBeGreaterThanOrEqual(0)
    }
  })

  it('热力图合计等于对应事件数', () => {
    const heat = heatOf(a.events, 'in')
    const sum = heat.grid.flat().reduce((s, v) => s + v, 0)
    expect(sum).toBe(a.events.filter((e) => e.to === '已归还').length)
    expect(heat.total).toBe(sum)
    expect(heat.max).toBe(Math.max(...heat.grid.flat()))
  })
})

describe('热力图分格', () => {
  it('按周一起始、每 2 小时一格', () => {
    expect(cellOf(new Date(2026, 11, 28, 6, 0).getTime())).toEqual({ row: 0, col: 0 }) // 周一
    expect(cellOf(new Date(2026, 11, 27, 23, 59).getTime())).toEqual({ row: 6, col: 8 }) // 周日
    expect(cellOf(new Date(2026, 11, 30, 19, 30).getTime())).toEqual({ row: 2, col: 6 })
    expect(bucketLabel(6)).toBe('18:00–20:00')
  })

  it('色阶 0 为空，1–5 档不越界', () => {
    expect(heatLevel(0, 40)).toBe(0)
    expect(heatLevel(1, 40)).toBe(1)
    expect(heatLevel(40, 40)).toBe(5)
    expect(heatLevel(3, 3)).toBe(3)
  })
})
