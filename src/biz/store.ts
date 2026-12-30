// 续途 B 端会话内状态。不写 localStorage，刷新页面即恢复初始演示数据。
// 所有会改数据的操作都在这里，并且先过 rules.ts 的校验。
import { create } from 'zustand'
import {
  BAG_SEQ,
  CASES,
  ORDERS,
  REGIONS,
  REPLENISH,
  SCAN_BAGS,
  STATIONS,
  STOCK,
  TASKS,
  type Case,
  type Region,
  type Replenish,
  type Station,
} from './data'
import {
  SIZES,
  STAGE_FOR,
  advanceBag,
  bagIdOf,
  bindCheck,
  taskBags,
  type Order,
  type OrderStatus,
  type QcDecision,
  type ScanAction,
  type ScanBag,
  type Size,
  type Stock,
  type Task,
} from './rules'

export type Result = { ok: true; msg: string } | { ok: false; reason: string }
export type StationFilter = 'all' | 'warn' | 'full'
export type AssetView = 'stock' | 'region'

export interface ScanLog {
  id: number
  bagId: string
  text: string
}

interface Data {
  orders: Order[]
  stock: Stock
  bagSeq: Record<Size, number>
  /** 本次会话里新绑的单数 */
  boundNow: number
  replenish: Replenish[]
  regions: Region[]
  cases: Case[]
  tasks: Task[]
  bags: ScanBag[]
  /** 扫码已识别、等待确认的袋 */
  scanned: string | null
  scanLog: ScanLog[]
  /** 本次会话里新增的回收量与合格量，计入今天的结算 */
  todayExtra: { collected: number; qualified: number }
  stations: Station[]
  // 跨 Tab 保留的界面选择
  orderFilter: OrderStatus
  assetView: AssetView
  scanAction: ScanAction
  stationFilter: StationFilter
  casesOpen: boolean
}

interface Actions {
  set: (patch: Partial<Data>) => void
  bind: (orderId: string, size: Size) => Result
  requestReplenish: (qty: Record<Size, number>) => Result
  receiveReplenish: (id: string) => Result
  remindRegion: (id: string) => Result
  requestPickup: (id: string) => Result
  submitEvidence: (id: string) => Result
  acceptTask: (id: string) => Result
  completeTask: (id: string) => Result
  scan: () => Result
  confirmScan: (decision?: QcDecision) => Result
  setScanAction: (action: ScanAction) => void
  dispatchStation: (id: string) => Result
  finishDispatch: (id: string) => Result
  toggleHidden: (id: string) => void
  reset: () => void
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T
const initial = (): Data => ({
  orders: clone(ORDERS),
  stock: clone(STOCK),
  bagSeq: { ...BAG_SEQ },
  boundNow: 0,
  replenish: clone(REPLENISH),
  regions: clone(REGIONS),
  cases: clone(CASES),
  tasks: clone(TASKS),
  bags: clone(SCAN_BAGS),
  scanned: null,
  scanLog: [],
  todayExtra: { collected: 0, qualified: 0 },
  stations: clone(STATIONS),
  orderFilter: '待绑定',
  assetView: 'stock',
  scanAction: '收袋',
  stationFilter: 'all',
  casesOpen: false,
})

const fail = (reason: string): Result => ({ ok: false, reason })

export const useBiz = create<Data & Actions>((set, get) => ({
  ...initial(),
  set: (patch) => set(patch),

  /* ---------- 商家端 ---------- */

  bind: (orderId, size) => {
    const s = get()
    const order = s.orders.find((o) => o.id === orderId)
    if (!order) return fail('没有找到这张订单')
    const check = bindCheck(order, size, s.stock)
    if (!check.ok) return check
    const bagId = bagIdOf(size, s.bagSeq[size])
    set({
      orders: s.orders.map((o) => (o.id === orderId ? { ...o, status: '已绑袋', size, bagId, placedAt: '刚刚绑袋' } : o)),
      stock: { ...s.stock, [size]: { ...s.stock[size], available: s.stock[size].available - 1, inUse: s.stock[size].inUse + 1 } },
      bagSeq: { ...s.bagSeq, [size]: s.bagSeq[size] + 1 },
      boundNow: s.boundNow + 1,
    })
    return { ok: true, msg: `已绑定 ${bagId}` }
  },

  requestReplenish: (qty) => {
    const total = qty.M + qty.L
    if (total <= 0) return fail('请至少申领 1 只')
    if (Object.values(qty).some((n) => n < 0 || !Number.isInteger(n))) return fail('申领数量必须是非负整数')
    const s = get()
    const id = `BH-1230-${String(s.replenish.filter((r) => r.id.startsWith('BH-1230')).length + 1).padStart(2, '0')}`
    set({ replenish: [{ id, qty: { ...qty }, status: '配送中', eta: '预计明天 10:00 前送达' }, ...s.replenish] })
    return { ok: true, msg: `补货申请 ${id} 已提交` }
  },

  receiveReplenish: (id) => {
    const s = get()
    const req = s.replenish.find((r) => r.id === id)
    if (!req) return fail('没有找到这条补货申请')
    if (req.status === '已到货') return fail('这批补货已经入库，不能重复入库')
    const stock = { ...s.stock }
    for (const size of SIZES) stock[size] = { ...stock[size], available: stock[size].available + req.qty[size] }
    set({ stock, replenish: s.replenish.map((r) => (r.id === id ? { ...r, status: '已到货', eta: '已入库' } : r)) })
    return { ok: true, msg: `${id} 已到货入库` }
  },

  remindRegion: (id) => {
    const s = get()
    const region = s.regions.find((r) => r.id === id)
    if (!region) return fail('没有找到这个片区')
    if (region.reminded) return fail('今天已经提醒过这个片区')
    set({ regions: s.regions.map((r) => (r.id === id ? { ...r, reminded: true } : r)) })
    return { ok: true, msg: `已向 ${region.awaiting} 位用户发送回流提醒` }
  },

  // 商家申请上门回收，会在快递公司端生成一条顺路回收任务
  requestPickup: (id) => {
    const s = get()
    const region = s.regions.find((r) => r.id === id)
    if (!region) return fail('没有找到这个片区')
    if (region.pickupTaskId) return fail('这个片区已经申请过上门回收')
    const taskId = `RW-1230-${String(s.tasks.length + 1).padStart(2, '0')}`
    const m = Math.round(region.stuck * 0.85)
    const task: Task = {
      id: taskId,
      place: `${region.name}（商家申请）`,
      addr: '集中上门回收滞留袋',
      bags: { M: m, L: region.stuck - m },
      detourKm: 2.4,
      mergedWith: 0,
      window: '明天 09:00–12:00',
      status: '待接单',
      fromMerchant: true,
    }
    set({ regions: s.regions.map((r) => (r.id === id ? { ...r, pickupTaskId: taskId } : r)), tasks: [...s.tasks, task] })
    return { ok: true, msg: `已生成回收任务 ${taskId}，可在快递公司端查看` }
  },

  submitEvidence: (id) => {
    const s = get()
    const c = s.cases.find((x) => x.id === id)
    if (!c) return fail('没有找到这条异常')
    if (c.status !== '待举证') return fail(`这条异常当前为「${c.status}」，不需要再举证`)
    set({ cases: s.cases.map((x) => (x.id === id ? { ...x, status: '定责中' } : x)) })
    return { ok: true, msg: '举证已提交，等待平台定责' }
  },

  /* ---------- 快递公司端 ---------- */

  acceptTask: (id) => {
    const s = get()
    const task = s.tasks.find((t) => t.id === id)
    if (!task) return fail('没有找到这个任务')
    if (task.status !== '待接单') return fail(`任务当前为「${task.status}」`)
    set({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: '已接单' } : t)) })
    return { ok: true, msg: '已接单，已并入今日路线' }
  },

  // 确认取袋后，这批袋计入今天的回收量；同一任务只计一次
  completeTask: (id) => {
    const s = get()
    const task = s.tasks.find((t) => t.id === id)
    if (!task) return fail('没有找到这个任务')
    if (task.status !== '已接单') return fail(task.status === '已取袋' ? '这个任务已经取过袋' : '请先接单')
    const n = taskBags(task)
    set({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, status: '已取袋' } : t)),
      todayExtra: { ...s.todayExtra, collected: s.todayExtra.collected + n },
    })
    return { ok: true, msg: `已取袋 ${n} 件，计入今日回收量` }
  },

  setScanAction: (action) => set({ scanAction: action, scanned: null }),

  // 扫码只负责识别：找到一只处在该动作对应阶段的袋，状态不变
  scan: () => {
    const s = get()
    const stage = STAGE_FOR[s.scanAction]
    const next = s.bags.find((b) => b.stage === stage && b.id !== s.scanned) ?? s.bags.find((b) => b.stage === stage)
    if (!next) {
      set({ scanned: null })
      return fail(`没有「${stage}」的袋可以${s.scanAction}`)
    }
    set({ scanned: next.id })
    return { ok: true, msg: `已识别 ${next.id}` }
  },

  // 确认才会改变袋体阶段
  confirmScan: (decision) => {
    const s = get()
    const bag = s.bags.find((b) => b.id === s.scanned)
    if (!bag) return fail('请先扫码识别一只袋')
    const res = advanceBag(bag, s.scanAction, decision)
    if (!res.ok) return res
    const text = s.scanAction === '质检' ? `质检：${decision}` : `${s.scanAction}完成`
    set({
      bags: s.bags.map((b) => (b.id === bag.id ? { ...b, stage: res.stage } : b)),
      scanned: null,
      scanLog: [{ id: s.scanLog.length + 1, bagId: bag.id, text }, ...s.scanLog],
      todayExtra: {
        collected: s.todayExtra.collected + (s.scanAction === '收袋' ? 1 : 0),
        qualified: s.todayExtra.qualified + (decision === '继续投放' ? 1 : 0),
      },
    })
    return { ok: true, msg: `${bag.id} ${text}` }
  },

  dispatchStation: (id) => {
    const s = get()
    const st = s.stations.find((x) => x.id === id)
    if (!st) return fail('没有找到这个网点')
    if (st.dispatch) return fail('已经指派过清运')
    set({ stations: s.stations.map((x) => (x.id === id ? { ...x, dispatch: '清运车约 40 分钟后到达' } : x)) })
    return { ok: true, msg: '已指派清运' }
  },

  finishDispatch: (id) => {
    const s = get()
    const st = s.stations.find((x) => x.id === id)
    if (!st) return fail('没有找到这个网点')
    if (!st.dispatch) return fail('这个网点没有进行中的清运')
    const left = Math.round(st.capacity * 0.15)
    set({ stations: s.stations.map((x) => (x.id === id ? { ...x, used: left, dispatch: null } : x)) })
    return { ok: true, msg: `清运完成，清走 ${st.used - left} 件` }
  },

  toggleHidden: (id) => set((s) => ({ stations: s.stations.map((x) => (x.id === id ? { ...x, hidden: !x.hidden } : x)) })),

  reset: () => set(initial()),
}))
