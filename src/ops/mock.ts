// 续途运营工作台 — 演示数据（DEMO DATA）
// 门店、站点、包装与流转记录全部为虚构。流转记录由固定随机种子的模拟器生成，
// 每一步都经过 applyTransition，所以历史数据与页面上的操作遵守同一套规则。

import { DAY, HOUR, LIFE, applyTransition, type Pkg, type PkgEvent, type PkgType, type Role, type Status } from './model'

/** 演示时钟：所有“今天 / 剩余 / 逾期”都以它为准 */
export const DEMO_NOW = new Date(2026, 11, 30, 10, 30, 0).getTime()
export const HISTORY_DAYS = 30

export interface Site {
  id: string
  name: string
  short: string
  area: string
}

export const STORES: Site[] = [
  { id: 'S1', name: '演示 · 禾木生活 徐汇仓店', short: '徐汇仓店', area: '徐汇区' },
  { id: 'S2', name: '演示 · 禾木生活 静安店', short: '静安店', area: '静安区' },
  { id: 'S3', name: '演示 · 禾木生活 浦东前置仓', short: '浦东前置仓', area: '浦东新区' },
  { id: 'S4', name: '演示 · 禾木生活 闵行店', short: '闵行店', area: '闵行区' },
]

export const STATIONS: Site[] = [
  { id: 'T1', name: '演示 · 梧桐里驿站', short: '梧桐里驿站', area: '徐汇区' },
  { id: 'T2', name: '演示 · 漕溪路站点', short: '漕溪路站点', area: '徐汇区' },
  { id: 'T3', name: '演示 · 曹家渡站点', short: '曹家渡站点', area: '静安区' },
  { id: 'T4', name: '演示 · 张江驿站', short: '张江驿站', area: '浦东新区' },
  { id: 'T5', name: '演示 · 莘庄集散点', short: '莘庄集散点', area: '闵行区' },
]

export const sitesFor = (role: Role) => (role === 'merchant' ? STORES : STATIONS)
export const siteName = (id: string) => [...STORES, ...STATIONS].find((s) => s.id === id)?.short ?? id

/** 各门店的包装归还到各站点的倾向（按 STATIONS 顺序） */
const AFFINITY: Record<string, number[]> = {
  S1: [5, 4, 1, 0.5, 1],
  S2: [1.5, 1, 6, 0.5, 0.5],
  S3: [0.5, 0.5, 0.5, 7, 0.5],
  S4: [1, 1.5, 0.5, 0.5, 6],
}
const STORE_WEIGHT = [3.2, 2.2, 2.6, 2]

// 各类动作的时段分布（24 小时权重）
const hours = (pairs: Array<[number, number]>) => {
  const w = Array.from({ length: 24 }, () => 0)
  for (const [h, v] of pairs) w[h] = v
  return w
}
const STORE_HOURS = hours([[9, 2], [10, 4], [11, 3], [13, 2], [14, 3], [15, 4], [16, 3], [17, 2], [18, 1]])
const SIGN_HOURS = hours([[9, 1], [10, 2], [11, 3], [12, 2], [14, 2], [15, 2], [16, 3], [17, 4], [18, 3], [19, 2], [20, 1]])
const RETURN_HOURS = hours([
  [7, 0.6], [8, 1.2], [9, 1.2], [10, 1], [11, 1.4], [12, 2.6], [13, 2], [14, 1],
  [15, 1], [16, 1.4], [17, 2.4], [18, 4], [19, 4.4], [20, 3.4], [21, 1.8], [22, 0.6],
])
const WORK_HOURS = hours([[9, 3], [10, 3], [11, 2], [13, 2], [14, 3], [15, 3], [16, 2], [17, 2], [18, 1]])
// 星期接受概率（Date.getDay 顺序：周日在前）
const RETURN_DOW = [1, 0.6, 0.55, 0.55, 0.6, 0.8, 1]
const STORE_DOW = [0.35, 1, 1, 1, 1, 1, 0.55]

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface Dataset {
  packages: Pkg[]
  events: PkgEvent[]
}

export const orderIdAt = (at: number, seq: number) => {
  const d = new Date(at)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `XD${mm}${dd}-${String(seq).padStart(5, '0')}`
}

export function buildDataset(now = DEMO_NOW, seed = 2027, count = 260): Dataset {
  const rng = mulberry32(seed)
  const between = (a: number, b: number) => a + rng() * (b - a)
  const pick = (weights: number[]) => {
    const sum = weights.reduce((s, w) => s + w, 0)
    let r = rng() * sum
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i]
      if (r <= 0) return i
    }
    return weights.length - 1
  }

  /** 把最早可发生时间落到该动作的营业时段内，可选按星期再顺延 */
  const schedule = (earliest: number, hourWeights: number[], dow?: number[]) => {
    const d = new Date(earliest)
    const h0 = d.getHours()
    const m0 = d.getMinutes()
    const rest = hourWeights.map((w, h) => (h >= h0 ? w : 0))
    if (rest.some((w) => w > 0)) {
      const h = pick(rest)
      d.setHours(h, h === h0 ? Math.min(59, m0 + 1 + Math.floor(rng() * (59 - m0))) : Math.floor(rng() * 60), 0, 0)
    } else {
      d.setDate(d.getDate() + 1)
      d.setHours(pick(hourWeights), Math.floor(rng() * 60), 0, 0)
    }
    if (dow) {
      for (let i = 0; i < 3 && rng() > dow[d.getDay()]; i++) {
        d.setDate(d.getDate() + 1)
        d.setHours(pick(hourWeights), Math.floor(rng() * 60), 0, 0)
      }
    }
    return Math.max(d.getTime(), earliest + 60_000)
  }

  const start = now - (HISTORY_DAYS + 14) * DAY
  const packages: Pkg[] = []
  const events: PkgEvent[] = []
  let orderSeq = 4000

  for (let i = 1; i <= count; i++) {
    rng() // 原来这里随机分袋 / 箱；现在只有循环袋，但保留这次取数，后面的随机序列不变
    const type: PkgType = 'bag'
    const maxCycles = LIFE[type]
    const storeIdx = pick(STORE_WEIGHT)
    const store = STORES[storeIdx]
    // 少量包装接近设计寿命，会在演示周期内自然走到「寿命终止」
    const nearEnd = rng() < 0.03
    let pkg: Pkg = {
      id: `XT-B-${String(i).padStart(5, '0')}`,
      type,
      status: '可再次投放',
      cycles: nearEnd ? maxCycles - 1 - Math.floor(rng() * 2) : Math.floor(rng() * maxCycles * 0.8),
      maxCycles,
      storeId: store.id,
      stationId: STATIONS[pick(AFFINITY[store.id])].id,
      orderId: null,
      dueAt: null,
      qc: null,
      updatedAt: start + rng() * 12 * DAY,
    }

    for (let guard = 0; guard < 80; guard++) {
      let to: Status
      let at: number
      let role: Role = 'station'
      let stationId: string | undefined
      let orderId: string | undefined
      const t = pkg.updatedAt

      if (pkg.status === '寿命终止') break
      switch (pkg.status) {
        case '可再次投放':
          to = '待绑定'
          role = 'merchant'
          at = schedule(t + between(6, 60) * HOUR, STORE_HOURS, STORE_DOW)
          break
        case '待绑定':
          to = '运输中'
          role = 'merchant'
          at = schedule(t + between(3, 30) * HOUR, STORE_HOURS, STORE_DOW)
          orderId = orderIdAt(at, ++orderSeq)
          break
        case '运输中':
          to = '待归还'
          at = schedule(t + between(20, 70) * HOUR, SIGN_HOURS)
          break
        case '待归还': {
          to = '已归还'
          const r = rng()
          // 多数按期归还，少数逾期归还，极少数长期滞留
          const wait = r < 0.78 ? between(4, 96) : r < 0.93 ? between(96, 150) : r < 0.985 ? between(170, 260) : between(320, 900)
          at = schedule(t + wait * HOUR, RETURN_HOURS, RETURN_DOW)
          stationId = STATIONS[pick(AFFINITY[pkg.storeId])].id
          break
        }
        case '已归还':
          to = '待质检'
          at = schedule(t + between(1, 5) * HOUR, WORK_HOURS)
          break
        case '待质检': {
          const r = rng()
          to = pkg.cycles >= pkg.maxCycles ? '寿命终止' : r < 0.915 ? '清洁中' : r < 0.988 ? '待维修' : '寿命终止'
          at = schedule(t + between(2, 10) * HOUR, WORK_HOURS)
          break
        }
        case '待维修':
          to = rng() < 0.88 ? '清洁中' : '寿命终止'
          at = schedule(t + between(24, 72) * HOUR, WORK_HOURS)
          break
        default:
          to = '可再次投放'
          at = schedule(t + between(8, 30) * HOUR, WORK_HOURS)
      }

      if (at > now) break
      const res = applyTransition(pkg, to, { at, role, stationId, orderId })
      if (!res.ok) throw new Error(`mock ${pkg.id}: ${res.reason}`)
      pkg = res.pkg
      if (at >= now - HISTORY_DAYS * DAY) events.push(res.event)
    }
    packages.push(pkg)
  }

  events.sort((a, b) => b.at - a.at)
  return { packages, events }
}
