// 续途运营工作台 — 状态字典、流转规则与聚合口径（纯函数，无 UI 依赖）

export const HOUR = 3_600_000
export const DAY = 24 * HOUR
export const RETURN_WINDOW_DAYS = 7

/** 统一状态字典：全系统只使用这 9 个状态 */
export const STATUSES = [
  '待绑定',
  '运输中',
  '待归还',
  '已归还',
  '待质检',
  '清洁中',
  '待维修',
  '可再次投放',
  '寿命终止',
] as const
export type Status = (typeof STATUSES)[number]

export type Role = 'merchant' | 'station'
export type Actor = Role | 'system'
/** 续途只有循环袋一种包装 */
export type PkgType = 'bag'
/** 对应 App 里 Pill 组件的色调 */
export type Tone = 'gray' | 'leaf' | 'amber' | 'neutral' | 'clay' | 'forest' | 'dark'
export type QcResult = '通过' | '需维修' | '维修后通过' | '报废'
export type Metric = 'in' | 'out'

export const ROLE_LABEL: Record<Role, string> = { merchant: '商家端', station: '快递站点运营端' }
export const TYPE_LABEL: Record<PkgType, string> = { bag: '循环袋' }
/** 设计寿命（可循环次数），演示口径 */
export const LIFE: Record<PkgType, number> = { bag: 30 }

export const STATUS_META: Record<Status, { tone: Tone; hint: string }> = {
  待绑定: { tone: 'gray', hint: '已到店，等待绑定订单' },
  运输中: { tone: 'leaf', hint: '已绑定订单，随快件配送' },
  待归还: { tone: 'amber', hint: '收件人已签收，7 天内归还' },
  已归还: { tone: 'neutral', hint: '站点已确认实物入站' },
  待质检: { tone: 'amber', hint: '排队等待质检' },
  清洁中: { tone: 'leaf', hint: '质检通过，清洁消毒中' },
  待维修: { tone: 'clay', hint: '有可修复损伤，等待维修' },
  可再次投放: { tone: 'forest', hint: '已入可用库存，等待门店领用' },
  寿命终止: { tone: 'dark', hint: '已退出循环，进入材料回收' },
}

export interface Transition {
  from: Status
  to: Status
  actor: Actor
  label: string
  note: string
}

/** 允许的状态流转。不在表内的流转一律拒绝。 */
export const TRANSITIONS: Transition[] = [
  { from: '待绑定', to: '运输中', actor: 'merchant', label: '绑定订单并发出', note: '绑定订单，交快递揽收' },
  { from: '运输中', to: '待归还', actor: 'system', label: '模拟签收', note: '收件人签收，开始 7 天归还计时' },
  { from: '待归还', to: '已归还', actor: 'station', label: '确认入站', note: '站点扫码确认实物入站' },
  { from: '已归还', to: '待质检', actor: 'station', label: '送入质检', note: '进入质检队列' },
  { from: '待质检', to: '清洁中', actor: 'station', label: '质检通过，送清洁', note: '质检通过' },
  { from: '待质检', to: '待维修', actor: 'station', label: '需要维修', note: '质检发现可修复损伤' },
  { from: '待质检', to: '寿命终止', actor: 'station', label: '判定报废', note: '质检判定不可继续使用' },
  { from: '待维修', to: '清洁中', actor: 'station', label: '维修完成，送清洁', note: '维修完成' },
  { from: '待维修', to: '寿命终止', actor: 'station', label: '无法修复，报废', note: '维修评估无法修复' },
  { from: '清洁中', to: '可再次投放', actor: 'station', label: '清洁完成，入库', note: '清洁消毒完成，入可用库存' },
  { from: '可再次投放', to: '待绑定', actor: 'merchant', label: '领用到店', note: '门店领用，等待绑定订单' },
]

export interface Pkg {
  id: string
  type: PkgType
  status: Status
  /** 已完成的循环次数（每次站点确认入站 +1） */
  cycles: number
  maxCycles: number
  /** 归属门店（固定） */
  storeId: string
  /** 最近一次归还的站点 */
  stationId: string
  orderId: string | null
  dueAt: number | null
  qc: QcResult | null
  updatedAt: number
}

export interface PkgEvent {
  id: string
  pkgId: string
  pkgType: PkgType
  at: number
  from: Status
  to: Status
  actor: Actor
  storeId: string
  stationId: string
  orderId: string | null
  note: string
  /** 仅「已归还」事件：是否超过归还期限 */
  late?: boolean
}

export interface TransitionCtx {
  at: number
  role: Role
  /** 确认入站时写入的站点 */
  stationId?: string
  /** 绑定订单时写入的订单号 */
  orderId?: string
}

export type TransitionResult = { ok: true; pkg: Pkg; event: PkgEvent } | { ok: false; reason: string }

export const transitionsFrom = (status: Status) => TRANSITIONS.filter((t) => t.from === status)

/** 该角色能否执行此流转；系统流转在演示中对两种角色都开放并标注「模拟」 */
export const canAct = (t: Transition, role: Role) => t.actor === 'system' || t.actor === role

/** 达到设计寿命后，质检与维修只能判定寿命终止 */
export const lifeBlocked = (pkg: Pkg, t: Transition) =>
  pkg.cycles >= pkg.maxCycles && (t.to === '清洁中' || t.to === '待维修')

export function applyTransition(pkg: Pkg, to: Status, ctx: TransitionCtx): TransitionResult {
  const t = TRANSITIONS.find((x) => x.from === pkg.status && x.to === to)
  if (!t) return { ok: false, reason: `不允许从「${pkg.status}」流转到「${to}」` }
  if (!canAct(t, ctx.role)) return { ok: false, reason: `该操作需由${ROLE_LABEL[t.actor as Role]}执行` }
  if (lifeBlocked(pkg, t)) return { ok: false, reason: '已达设计寿命，只能判定寿命终止' }
  if (ctx.at <= pkg.updatedAt) return { ok: false, reason: '操作时间早于上一次流转' }
  if (to === '运输中' && !ctx.orderId) return { ok: false, reason: '发出前必须绑定订单' }

  const next: Pkg = { ...pkg, status: to, updatedAt: ctx.at }
  let late: boolean | undefined

  if (to === '运输中') next.orderId = ctx.orderId ?? null
  if (to === '待归还') next.dueAt = ctx.at + RETURN_WINDOW_DAYS * DAY
  if (to === '已归还') {
    late = pkg.dueAt !== null && ctx.at > pkg.dueAt
    next.cycles = pkg.cycles + 1
    next.stationId = ctx.stationId ?? pkg.stationId
    next.dueAt = null
  }
  if (pkg.status === '待质检') next.qc = to === '清洁中' ? '通过' : to === '待维修' ? '需维修' : '报废'
  if (pkg.status === '待维修') next.qc = to === '清洁中' ? '维修后通过' : '报废'
  if (to === '待绑定') {
    next.orderId = null
    next.qc = null
  }

  const event: PkgEvent = {
    id: `${pkg.id}@${ctx.at}`,
    pkgId: pkg.id,
    pkgType: pkg.type,
    at: ctx.at,
    from: pkg.status,
    to,
    actor: t.actor,
    storeId: next.storeId,
    stationId: next.stationId,
    orderId: next.orderId,
    note: t.note,
    ...(late === undefined ? {} : { late }),
  }
  return { ok: true, pkg: next, event }
}

/* ---------- 范围与聚合 ---------- */

export const inScope = (x: { storeId: string; stationId: string }, role: Role, scopeId: string) =>
  scopeId === 'all' || (role === 'merchant' ? x.storeId === scopeId : x.stationId === scopeId)

export const isOverdue = (p: Pkg, now: number) => p.status === '待归还' && p.dueAt !== null && p.dueAt < now

export const WEEKDAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
/** 热力图列：06:00 起每 2 小时一格，共 9 格 */
export const BUCKETS = 9
export const BUCKET_START = 6
const pad = (v: number) => String(v).padStart(2, '0')
export const bucketLabel = (col: number) => `${pad(BUCKET_START + col * 2)}:00–${pad(BUCKET_START + col * 2 + 2)}:00`

export const metricMatch = (e: PkgEvent, metric: Metric) => e.to === (metric === 'in' ? '已归还' : '运输中')
export const METRIC_LABEL: Record<Metric, string> = { in: '归还入站', out: '订单发出' }

export function cellOf(at: number): { row: number; col: number } {
  const d = new Date(at)
  const row = (d.getDay() + 6) % 7
  const col = Math.min(BUCKETS - 1, Math.max(0, Math.floor((d.getHours() - BUCKET_START) / 2)))
  return { row, col }
}

export interface Heat {
  grid: number[][]
  total: number
  max: number
  peak: { row: number; col: number } | null
}

export function heatOf(events: PkgEvent[], metric: Metric): Heat {
  const grid = WEEKDAYS.map(() => Array.from({ length: BUCKETS }, () => 0))
  let total = 0
  for (const e of events) {
    if (!metricMatch(e, metric)) continue
    const { row, col } = cellOf(e.at)
    grid[row][col] += 1
    total += 1
  }
  let max = 0
  let peak: Heat['peak'] = null
  grid.forEach((cells, row) =>
    cells.forEach((v, col) => {
      if (v > max) {
        max = v
        peak = { row, col }
      }
    }),
  )
  return { grid, total, max, peak }
}

/** 把数值分到 0（空）或 1–5 档 */
export const heatStep = (max: number) => Math.max(1, Math.ceil(max / 5))
export const heatLevel = (v: number, max: number) => (v <= 0 ? 0 : Math.min(5, Math.ceil(v / heatStep(max))))

/* ---------- 文案格式 ---------- */

export const fmtTime = (at: number) => {
  const d = new Date(at)
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export const fmtDateTime = (at: number) => {
  const d = new Date(at)
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${fmtTime(at)}`
}
export const dayKey = (at: number) => {
  const d = new Date(at)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
export const fmtDay = (at: number, now: number) => {
  const d = new Date(at)
  const label = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEKDAYS[(d.getDay() + 6) % 7]}`
  if (dayKey(at) === dayKey(now)) return `今天 · ${label}`
  if (dayKey(at) === dayKey(now - DAY)) return `昨天 · ${label}`
  return label
}
export const fmtDur = (ms: number) => {
  const h = Math.max(0, Math.floor(ms / HOUR))
  if (h < 1) return `${Math.max(1, Math.floor(ms / 60_000))} 分钟`
  if (h < 24) return `${h} 小时`
  const d = Math.floor(h / 24)
  return h % 24 === 0 ? `${d} 天` : `${d} 天 ${h % 24} 小时`
}
export const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '—')
