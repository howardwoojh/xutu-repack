// 续途 B 端（商家端 / 快递公司端）业务规则 — 纯函数，无 UI 依赖。
// 所有容量、费率、健康分系数都是演示口径。

/* ============ 码型与选袋校验（商家端） ============ */

/** 续途循环袋只有 M、L 两个码 */
export type Size = 'M' | 'L'
export const SIZES: Size[] = ['M', 'L']
/** 各码型的容积与承重上限（演示口径） */
export const SIZE_SPEC: Record<Size, { volumeL: number; weightKg: number }> = {
  M: { volumeL: 18, weightKg: 8 },
  L: { volumeL: 35, weightKg: 15 },
}

export interface Parcel {
  volumeL: number
  weightKg: number
  /** 不能装进循环袋的品类，如「液体」「尖锐物」 */
  restricted: string | null
}

export interface SizeCheck {
  size: Size
  allowed: boolean
  recommended: boolean
  /** 给人看的说明：推荐 / 可用，偏大 / 禁用原因 */
  note: string
}

export interface SizeResult {
  /** 整单禁用循环袋的原因；为 null 表示可以用 */
  banned: string | null
  recommended: Size | null
  sizes: SizeCheck[]
}

/** 选袋校验：推荐能装下的最小码；装不下的码禁用；受限品类整单禁用 */
export function checkSizes(p: Parcel): SizeResult {
  const fits = (s: Size) => p.volumeL <= SIZE_SPEC[s].volumeL && p.weightKg <= SIZE_SPEC[s].weightKg
  const banned = p.restricted ? `含${p.restricted}，禁用循环袋` : !fits('L') ? '超出 L 码上限，禁用循环袋' : null
  const recommended = banned ? null : (SIZES.find(fits) ?? null)
  const sizes = SIZES.map<SizeCheck>((size) => {
    if (banned) return { size, allowed: false, recommended: false, note: '禁用' }
    if (!fits(size)) {
      const over = p.volumeL > SIZE_SPEC[size].volumeL ? `体积超出 ${SIZE_SPEC[size].volumeL} L` : `超重 ${SIZE_SPEC[size].weightKg} kg`
      return { size, allowed: false, recommended: false, note: over }
    }
    return { size, allowed: true, recommended: size === recommended, note: size === recommended ? '推荐' : '可用，偏大' }
  })
  return { banned, recommended, sizes }
}

export type OrderStatus = '待绑定' | '已绑袋' | '异常'
export interface Order extends Parcel {
  id: string
  buyer: string
  goods: string
  placedAt: string
  status: OrderStatus
  size: Size | null
  bagId: string | null
  issue: string | null
}

export interface SizeStock {
  available: number
  /** 安全库存线 */
  safety: number
  inUse: number
  awaiting: number
  service: number
}
export type Stock = Record<Size, SizeStock>

export const stockTotal = (s: SizeStock) => s.available + s.inUse + s.awaiting + s.service
export const stockLevel = (s: SizeStock): 'ok' | 'low' | 'out' => (s.available === 0 ? 'out' : s.available < s.safety ? 'low' : 'ok')

export const bagIdOf = (size: Size, seq: number) => `XT-${size}-${String(seq).padStart(8, '0')}`

/** 绑袋前校验：只有待绑定、未禁用、码型可用且有库存时才能绑 */
export function bindCheck(order: Order, size: Size, stock: Stock): { ok: true } | { ok: false; reason: string } {
  if (order.status !== '待绑定') return { ok: false, reason: `订单当前为「${order.status}」，不能重复绑袋` }
  const res = checkSizes(order)
  if (res.banned) return { ok: false, reason: res.banned }
  const check = res.sizes.find((x) => x.size === size)!
  if (!check.allowed) return { ok: false, reason: `${size} 码禁用：${check.note}` }
  if (stock[size].available <= 0) return { ok: false, reason: `${size} 码没有可用袋，请先申领补货` }
  return { ok: true }
}

/** 这张订单现在能绑的码型（可用且有库存），推荐码排最前 */
export function bindableSizes(order: Order, stock: Stock): Size[] {
  if (order.status !== '待绑定') return []
  const res = checkSizes(order)
  return res.sizes
    .filter((x) => x.allowed && stock[x.size].available > 0)
    .sort((a, b) => Number(b.recommended) - Number(a.recommended))
    .map((x) => x.size)
}

export const ratePct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '—')

/* ============ 成本对比（商家端） ============ */

/** 单均成本，单位：分 */
export const COST = {
  carton: [
    { item: '纸箱', cents: 210 },
    { item: '胶带与填充', cents: 70 },
  ],
  loop: [
    { item: '循环袋租用', cents: 120 },
    { item: '清洁分摊', cents: 30 },
    { item: '丢损分摊', cents: 15 },
  ],
}
const sum = (rows: { cents: number }[]) => rows.reduce((s, r) => s + r.cents, 0)

export function costCompare(orders: number) {
  const carton = sum(COST.carton)
  const loop = sum(COST.loop)
  return {
    carton,
    loop,
    savePerOrder: carton - loop,
    saveRate: (carton - loop) / carton,
    cartonTotal: carton * orders,
    loopTotal: loop * orders,
    saveTotal: (carton - loop) * orders,
  }
}

/* ============ 袋体健康分与质检判定（快递公司端） ============ */

export interface BagCondition {
  cycles: number
  life: number
  /** 轻微磨损处数 */
  scuffs: number
  zipperOk: boolean
  sealOk: boolean
  stained: boolean
}

/** 健康分 0–100：循环损耗最多扣 40，磨损每处 6，拉链 22，封口 18，污渍 5 */
export function healthScore(b: BagCondition): number {
  const wear = Math.round(Math.min(1, b.cycles / b.life) * 40)
  const raw = 100 - wear - b.scuffs * 6 - (b.zipperOk ? 0 : 22) - (b.sealOk ? 0 : 18) - (b.stained ? 5 : 0)
  return Math.max(0, Math.min(100, raw))
}

export type QcDecision = '继续投放' | '转维修' | '退役'
export const QC_DECISIONS: QcDecision[] = ['继续投放', '转维修', '退役']

export interface QcAdvice {
  score: number
  grade: '良好' | '需维修' | '应退役'
  suggest: QcDecision
  allowed: Record<QcDecision, boolean>
  /** 某个判定不可选时的原因 */
  why: Partial<Record<QcDecision, string>>
}

export function qcAdvice(b: BagCondition): QcAdvice {
  const score = healthScore(b)
  const why: QcAdvice['why'] = {}
  if (b.cycles >= b.life) {
    why.继续投放 = '已达设计寿命'
    why.转维修 = '已达设计寿命'
    return { score, grade: '应退役', suggest: '退役', allowed: { 继续投放: false, 转维修: false, 退役: true }, why }
  }
  const broken = !b.zipperOk || !b.sealOk
  if (score >= 80 && !broken) return { score, grade: '良好', suggest: '继续投放', allowed: { 继续投放: true, 转维修: true, 退役: true }, why }
  if (broken) why.继续投放 = '拉链或封口损坏，不能直接投放'
  else why.继续投放 = '健康分低于 80'
  if (score >= 60) return { score, grade: '需维修', suggest: '转维修', allowed: { 继续投放: false, 转维修: true, 退役: true }, why }
  const repairable = score >= 40
  if (!repairable) why.转维修 = '健康分低于 40，不值得维修'
  return { score, grade: '应退役', suggest: '退役', allowed: { 继续投放: false, 转维修: repairable, 退役: true }, why }
}

/* ============ 扫码流程（快递公司端） ============ */

export type ScanAction = '收袋' | '入库' | '质检'
export const SCAN_ACTIONS: ScanAction[] = ['收袋', '入库', '质检']
export type BagStage = '待收' | '已收袋' | '已入库' | '可投放' | '维修中' | '已退役'

/** 每个动作只处理特定阶段的袋：不能跳过收袋直接入库，也不能未入库就质检 */
export const STAGE_FOR: Record<ScanAction, BagStage> = { 收袋: '待收', 入库: '已收袋', 质检: '已入库' }
const DECISION_STAGE: Record<QcDecision, BagStage> = { 继续投放: '可投放', 转维修: '维修中', 退役: '已退役' }

export interface ScanBag extends BagCondition {
  id: string
  size: Size
  stage: BagStage
  from: string
}

export function advanceBag(bag: ScanBag, action: ScanAction, decision?: QcDecision): { ok: true; stage: BagStage } | { ok: false; reason: string } {
  if (bag.stage !== STAGE_FOR[action]) return { ok: false, reason: `这只袋当前为「${bag.stage}」，不能执行${action}` }
  if (action === '收袋') return { ok: true, stage: '已收袋' }
  if (action === '入库') return { ok: true, stage: '已入库' }
  if (!decision) return { ok: false, reason: '质检需要给出判定' }
  const advice = qcAdvice(bag)
  if (!advice.allowed[decision]) return { ok: false, reason: advice.why[decision] ?? `不能判定为${decision}` }
  return { ok: true, stage: DECISION_STAGE[decision] }
}

/* ============ 顺路回收任务（快递公司端） ============ */

export type TaskStatus = '待接单' | '已接单' | '已取袋'
export interface Task {
  id: string
  place: string
  addr: string
  bags: Record<Size, number>
  detourKm: number
  /** 与几单派送合并；0 表示单独取件 */
  mergedWith: number
  window: string
  status: TaskStatus
  fromMerchant?: boolean
}

export const taskBags = (t: Task) => t.bags.M + t.bags.L

/** 结算费率，单位：分 / 件 */
export const RATE = { base: 80, bonus: 20, deduct: 200 }

/** 任务预估收益：按全部合格计 */
export const taskEstimate = (t: Task) => taskBags(t) * (RATE.base + RATE.bonus)

export function taskSummary(tasks: Task[]) {
  const open = tasks.filter((t) => t.status !== '已取袋')
  return {
    pendingBags: open.reduce((s, t) => s + taskBags(t), 0),
    mergeRate: tasks.length ? tasks.filter((t) => t.mergedWith > 0).length / tasks.length : 0,
    estimate: open.reduce((s, t) => s + taskEstimate(t), 0),
    done: tasks.length - open.length,
    total: tasks.length,
  }
}

/* ============ 回收收益结算（快递公司端） ============ */

export interface DayStat {
  date: string
  collected: number
  qualified: number
  anomalies: number
}

/** 应结 = 基础费 + 合格加成 − 异常扣减，金额单位：分 */
export function settle(d: Pick<DayStat, 'collected' | 'qualified' | 'anomalies'>) {
  const base = d.collected * RATE.base
  const bonus = d.qualified * RATE.bonus
  const deduct = d.anomalies * RATE.deduct
  return { base, bonus, deduct, total: base + bonus - deduct }
}

export function settleAll(days: DayStat[]) {
  return days.map(settle).reduce(
    (a, b) => ({ base: a.base + b.base, bonus: a.bonus + b.bonus, deduct: a.deduct + b.deduct, total: a.total + b.total }),
    { base: 0, bonus: 0, deduct: 0, total: 0 },
  )
}

/* ============ 网点容量（快递公司端） ============ */

export type OccLevel = 'ok' | 'warn' | 'full'
/** 占用率超过 85% 告警，达到 100% 为已满 */
export function occLevel(used: number, capacity: number): OccLevel {
  if (capacity <= 0 || used >= capacity) return 'full'
  return used / capacity > 0.85 ? 'warn' : 'ok'
}

/* ============ 金额格式 ============ */

export const yuan = (cents: number) => {
  const sign = cents < 0 ? '−' : ''
  const [int, dec] = (Math.abs(cents) / 100).toFixed(2).split('.')
  return `${sign}¥${int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${dec}`
}
