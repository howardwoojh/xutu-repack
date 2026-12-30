// 续途 B 端演示数据（DEMO DATA）。门店、快递公司、订单、袋体、网点、金额全部为虚构。
import type { DayStat, Order, ScanBag, Size, Stock, Task } from './rules'

export const TODAY_LABEL = '12月30日 周三'
export const MERCHANT = { name: '演示 · 禾木生活 徐汇仓店', id: 'SJ-310104-0027' }
export const COURIER = { name: '演示 · 顺程速运 徐汇分部', id: 'KD-310104-0009' }

/* ---------- 商家端 ---------- */

const order = (o: Partial<Order> & Pick<Order, 'id' | 'buyer' | 'goods' | 'placedAt' | 'volumeL' | 'weightKg'>): Order => ({
  restricted: null,
  status: '待绑定',
  size: null,
  bagId: null,
  issue: null,
  ...o,
})

export const ORDERS: Order[] = [
  order({ id: 'DD1230-0418', buyer: '陈**', goods: '羊毛围巾 ×1、针织手套 ×1', placedAt: '今天 10:42', volumeL: 5, weightKg: 0.8 }),
  order({ id: 'DD1230-0417', buyer: '王**', goods: '陶瓷马克杯 ×2（含缓冲内衬）', placedAt: '今天 10:36', volumeL: 11, weightKg: 2.4 }),
  order({ id: 'DD1230-0415', buyer: '李**', goods: '羽绒被 1.5 m ×1', placedAt: '今天 10:21', volumeL: 30, weightKg: 2.6 }),
  order({ id: 'DD1230-0412', buyer: '周**', goods: '洗衣液 2 L ×2', placedAt: '今天 10:08', volumeL: 6, weightKg: 4.3, restricted: '液体' }),
  order({ id: 'DD1230-0409', buyer: '赵**', goods: '落地折叠晾衣架 ×1', placedAt: '今天 09:55', volumeL: 48, weightKg: 6 }),
  order({ id: 'DD1230-0406', buyer: '吴**', goods: '棉质 T 恤 ×3', placedAt: '今天 09:47', volumeL: 7, weightKg: 0.9 }),
  order({ id: 'DD1230-0398', buyer: '孙**', goods: '运动鞋 ×1', placedAt: '今天 09:58 绑袋', volumeL: 14, weightKg: 1.3, status: '已绑袋', size: 'M', bagId: 'XT-M-00001231' }),
  order({ id: 'DD1230-0391', buyer: '郑**', goods: '帆布托特包 ×1', placedAt: '今天 09:31 绑袋', volumeL: 6, weightKg: 0.6, status: '已绑袋', size: 'M', bagId: 'XT-M-00001230' }),
  order({ id: 'DD1230-0385', buyer: '冯**', goods: '法兰绒毛毯 ×1', placedAt: '今天 09:12 绑袋', volumeL: 26, weightKg: 2.1, status: '已绑袋', size: 'L', bagId: 'XT-L-00000311' }),
  order({
    id: 'DD1229-0377',
    buyer: '钱**',
    goods: '保温杯 ×2',
    placedAt: '昨天 16:20',
    volumeL: 9,
    weightKg: 1.4,
    status: '异常',
    size: 'M',
    bagId: 'XT-M-00001207',
    issue: '袋码与订单不匹配：出库扫到的是 XT-L-00000655',
  }),
  order({
    id: 'DD1227-0291',
    buyer: '何**',
    goods: '纯棉四件套 ×1',
    placedAt: '12-27 14:05',
    volumeL: 22,
    weightKg: 3.2,
    status: '异常',
    size: 'L',
    bagId: 'XT-L-00000287',
    issue: '签收已超过 7 天仍未回流',
  }),
  order({
    id: 'DD1226-0254',
    buyer: '曹**',
    goods: '儿童绘本 ×6',
    placedAt: '12-26 11:40',
    volumeL: 12,
    weightKg: 3.6,
    status: '异常',
    size: 'M',
    bagId: 'XT-M-00001118',
    issue: '回收时发现袋体破损，待定责',
  }),
]

export const STOCK: Stock = {
  M: { available: 74, safety: 100, inUse: 190, awaiting: 147, service: 29 },
  L: { available: 3, safety: 20, inUse: 41, awaiting: 38, service: 8 },
}
/** 下一只可绑袋的流水号 */
export const BAG_SEQ: Record<Size, number> = { M: 1232, L: 312 }
/** 今天在本页操作之前已经完成的循环单 */
export const BOUND_TODAY_BASE = 37
/** 本月（不含今天）循环单 */
export const MONTH_ORDERS_BASE = 1126

/** 近 7 天各码型发出与回流（不含今天） */
export const RETURN_TABLE: { size: Size; sent: number; back: number }[] = [
  { size: 'M', sent: 530, back: 449 },
  { size: 'L', sent: 96, back: 71 },
]

export interface Replenish {
  id: string
  qty: Record<Size, number>
  status: '配送中' | '已到货'
  eta: string
}
export const REPLENISH: Replenish[] = [{ id: 'BH-1229-01', qty: { M: 40, L: 20 }, status: '配送中', eta: '预计今天 15:00 前送达' }]

export interface Region {
  id: string
  name: string
  /** 签收超过 7 天仍未回流 */
  stuck: number
  awaiting: number
  rate: number
  longestDays: number
  reminded: boolean
  pickupTaskId: string | null
}
export const REGIONS: Region[] = [
  { id: 'r1', name: '徐汇 · 漕河泾片区', stuck: 34, awaiting: 61, rate: 0.712, longestDays: 16, reminded: false, pickupTaskId: null },
  { id: 'r2', name: '闵行 · 莘庄片区', stuck: 21, awaiting: 44, rate: 0.768, longestDays: 12, reminded: false, pickupTaskId: null },
  { id: 'r3', name: '浦东 · 张江片区', stuck: 12, awaiting: 38, rate: 0.835, longestDays: 10, reminded: true, pickupTaskId: null },
  { id: 'r4', name: '静安 · 曹家渡片区', stuck: 6, awaiting: 27, rate: 0.891, longestDays: 9, reminded: false, pickupTaskId: null },
  { id: 'r5', name: '徐汇 · 梧桐里片区', stuck: 3, awaiting: 15, rate: 0.934, longestDays: 8, reminded: false, pickupTaskId: null },
]

export interface Case {
  id: string
  bagId: string
  type: string
  desc: string
  /** 涉及金额，单位：分 */
  cents: number
  status: '待举证' | '定责中' | '已定责'
  liable: '商家' | '快递公司' | '用户' | null
}
export const CASES: Case[] = [
  { id: 'YC-1226-02', bagId: 'XT-M-00001118', type: '袋体破损', desc: '回收时发现侧缝开裂约 6 cm，订单 DD1226-0254', cents: 2800, status: '待举证', liable: null },
  { id: 'YC-1229-05', bagId: 'XT-M-00001207', type: '袋码不匹配', desc: '出库扫码与订单绑定的袋码不一致，订单 DD1229-0377', cents: 0, status: '待举证', liable: null },
  { id: 'YC-1221-01', bagId: 'XT-L-00000655', type: '逾期未回流', desc: '签收 14 天未归还，已从用户押金扣除', cents: 1500, status: '已定责', liable: '用户' },
  { id: 'YC-1218-04', bagId: 'XT-L-00000287', type: '袋体污损', desc: '运输途中油渍污染，清洁后恢复使用', cents: 800, status: '已定责', liable: '快递公司' },
]

/* ---------- 快递公司端 ---------- */

export const TASKS: Task[] = [
  { id: 'RW-1230-01', place: '演示 · 梧桐里驿站', addr: '徐汇区梧桐里 12 号', bags: { M: 15, L: 2 }, detourKm: 0.2, mergedWith: 4, window: '13:30–15:00', status: '已接单' },
  { id: 'RW-1230-02', place: '演示 · 漕溪路智能柜 B 区', addr: '徐汇区漕溪路 88 弄', bags: { M: 11, L: 1 }, detourKm: 0.4, mergedWith: 3, window: '14:00–16:00', status: '待接单' },
  { id: 'RW-1230-03', place: '演示 · 银杏花园驿站', addr: '徐汇区银杏路 5 号', bags: { M: 13, L: 3 }, detourKm: 1.8, mergedWith: 0, window: '15:00–17:00', status: '待接单' },
  { id: 'RW-1230-04', place: '演示 · 澄江苑智能柜', addr: '徐汇区澄江路 201 弄', bags: { M: 9, L: 0 }, detourKm: 0.3, mergedWith: 2, window: '15:30–17:30', status: '待接单' },
  { id: 'RW-1230-05', place: '演示 · 栖云公寓前台', addr: '徐汇区栖云路 36 号', bags: { M: 5, L: 1 }, detourKm: 0.6, mergedWith: 1, window: '16:00–18:00', status: '待接单' },
  { id: 'RW-1230-06', place: '演示 · 青柠社区驿站', addr: '徐汇区青柠路 9 号', bags: { M: 13, L: 2 }, detourKm: 0.1, mergedWith: 5, window: '09:30–11:00', status: '已取袋' },
]

const LIFE = 60
const bag = (b: Partial<ScanBag> & Pick<ScanBag, 'id' | 'size' | 'stage' | 'cycles' | 'from'>): ScanBag => ({
  life: LIFE,
  scuffs: 0,
  zipperOk: true,
  sealOk: true,
  stained: false,
  ...b,
})
export const SCAN_BAGS: ScanBag[] = [
  bag({ id: 'XT-M-00001102', size: 'M', stage: '待收', cycles: 12, scuffs: 1, from: '梧桐里驿站' }),
  bag({ id: 'XT-M-00000761', size: 'M', stage: '待收', cycles: 31, scuffs: 2, from: '梧桐里驿站' }),
  bag({ id: 'XT-L-00000298', size: 'L', stage: '待收', cycles: 8, from: '漕溪路智能柜 B 区' }),
  bag({ id: 'XT-M-00001187', size: 'M', stage: '已收袋', cycles: 44, scuffs: 1, stained: true, from: '青柠社区驿站' }),
  bag({ id: 'XT-M-00000699', size: 'M', stage: '已收袋', cycles: 5, from: '青柠社区驿站' }),
  bag({ id: 'XT-M-00001043', size: 'M', stage: '已入库', cycles: 18, from: '青柠社区驿站' }),
  bag({ id: 'XT-M-00000987', size: 'M', stage: '已入库', cycles: 27, scuffs: 1, zipperOk: false, from: '银杏花园驿站' }),
  bag({ id: 'XT-L-00000144', size: 'L', stage: '已入库', cycles: 60, scuffs: 2, from: '澄江苑智能柜' }),
  bag({ id: 'XT-M-00000512', size: 'M', stage: '已入库', cycles: 39, scuffs: 3, sealOk: false, stained: true, from: '栖云公寓前台' }),
]

export interface Station {
  id: string
  name: string
  kind: '驿站' | '智能柜'
  used: number
  capacity: number
  /** 已指派清运时的预计到达说明 */
  dispatch: string | null
  /** 暂停在用户端显示 */
  hidden: boolean
}
export const STATIONS: Station[] = [
  { id: 'w1', name: '演示 · 梧桐里驿站', kind: '驿站', used: 172, capacity: 200, dispatch: null, hidden: false },
  { id: 'w2', name: '演示 · 漕溪路智能柜 B 区', kind: '智能柜', used: 60, capacity: 60, dispatch: null, hidden: false },
  { id: 'w3', name: '演示 · 银杏花园驿站', kind: '驿站', used: 96, capacity: 180, dispatch: null, hidden: false },
  { id: 'w4', name: '演示 · 澄江苑智能柜', kind: '智能柜', used: 44, capacity: 48, dispatch: null, hidden: false },
  { id: 'w5', name: '演示 · 栖云公寓前台', kind: '驿站', used: 18, capacity: 40, dispatch: null, hidden: false },
  { id: 'w6', name: '演示 · 青柠社区驿站', kind: '驿站', used: 150, capacity: 150, dispatch: '清运车约 25 分钟后到达', hidden: true },
  { id: 'w7', name: '演示 · 张江驿站', kind: '驿站', used: 121, capacity: 220, dispatch: null, hidden: false },
]

/** 今天在本页操作之前已经发生的回收量（含已完成的任务 RW-1230-06） */
export const TODAY_BASE: DayStat = { date: '12-30 周三', collected: 15, qualified: 9, anomalies: 0 }
export const THIS_WEEK: DayStat[] = [
  { date: '12-29 周二', collected: 158, qualified: 149, anomalies: 2 },
  { date: '12-28 周一', collected: 142, qualified: 136, anomalies: 1 },
]
export const LAST_WEEK: DayStat[] = [
  { date: '12-27 周日', collected: 96, qualified: 92, anomalies: 0 },
  { date: '12-26 周六', collected: 131, qualified: 124, anomalies: 1 },
  { date: '12-25 周五', collected: 167, qualified: 158, anomalies: 3 },
  { date: '12-24 周四', collected: 149, qualified: 143, anomalies: 0 },
  { date: '12-23 周三', collected: 138, qualified: 130, anomalies: 2 },
  { date: '12-22 周二', collected: 152, qualified: 147, anomalies: 1 },
  { date: '12-21 周一', collected: 144, qualified: 137, anomalies: 1 },
]

export interface CleanBatch {
  id: string
  time: string
  count: number
  /** 清洁中的批次还没有结果 */
  result: { pass: number; repair: number; retire: number } | null
}
export const BATCHES: CleanBatch[] = [
  { id: 'QJ-1230-02', time: '今天 09:40', count: 60, result: null },
  { id: 'QJ-1230-01', time: '今天 07:10', count: 48, result: { pass: 45, repair: 2, retire: 1 } },
  { id: 'QJ-1229-03', time: '昨天 18:20', count: 72, result: { pass: 68, repair: 3, retire: 1 } },
  { id: 'QJ-1229-02', time: '昨天 13:05', count: 56, result: { pass: 53, repair: 3, retire: 0 } },
  { id: 'QJ-1229-01', time: '昨天 08:15', count: 64, result: { pass: 60, repair: 2, retire: 2 } },
]
