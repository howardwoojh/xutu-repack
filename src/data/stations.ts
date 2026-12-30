import type { PkgType } from '../lib/rules'

// DEMO DATA — every station below is fictional. Names carry the 演示 prefix on purpose.

export type StationType = 'courier' | 'community' | 'locker' | 'store' | 'post'
export type StationStatus = 'available' | 'limited' | 'full' | 'closed'

export const STATION_TYPES: { id: StationType; label: string }[] = [
  { id: 'courier', label: '快递驿站' },
  { id: 'community', label: '社区回收站' },
  { id: 'locker', label: '智能回收柜' },
  { id: 'store', label: '便利店' },
  { id: 'post', label: '邮政网点' },
]

export const STATUS_META: Record<StationStatus, { en: string; zh: string; hint: string }> = {
  available: { en: 'Available', zh: '正常回收', hint: '可直接前往归还' },
  limited: { en: 'Limited', zh: '容量有限', hint: '余量不多，建议尽快前往' },
  full: { en: 'Full', zh: '已满', hint: '暂时无法接收，请选择其他网点' },
  closed: { en: 'Closed', zh: '暂时关闭', hint: '该网点暂停服务' },
}

export interface Station {
  id: string
  name: string
  type: StationType
  /** position on the 1000 x 1200 demo map */
  x: number
  y: number
  address: string
  area: string
  community: string
  hours: string
  capacity: number
  /** self = scan the station code only; both = scan or staff confirmation code */
  confirm: 'self' | 'both'
  accepts: PkgType[]
  /** 6-digit staff confirmation code (demo) */
  code: string
  closedReason?: string
}

export const MAP_SIZE = { w: 1000, h: 1200 }
export const USER_POS = { x: 480, y: 640 }
export const METERS_PER_UNIT = 2
export const DEMO_CITY = '上海'

export const STATIONS: Station[] = [
  { id: 's01', name: '演示驿站 · 梧桐里店', type: 'courier', x: 430, y: 560, address: '梧桐路 128 弄 3 号底商', area: '梧桐里商圈', community: '梧桐里', hours: '08:00–21:00', capacity: 40, confirm: 'both', accepts: ['bag'], code: '402817' },
  { id: 's02', name: '演示智能回收柜 · 澄江苑北门', type: 'locker', x: 560, y: 706, address: '澄江路 56 号 北门岗亭旁', area: '澄江路商圈', community: '澄江苑', hours: '24 小时', capacity: 24, confirm: 'self', accepts: ['bag'], code: '118205' },
  { id: 's03', name: '演示社区回收站 · 银杏花园', type: 'community', x: 296, y: 730, address: '银杏街 77 号 社区服务中心 1 层', area: '梧桐里商圈', community: '银杏花园', hours: '07:00–20:00', capacity: 30, confirm: 'self', accepts: ['bag'], code: '530926' },
  { id: 's04', name: '演示便利店 · 香樟路店', type: 'store', x: 668, y: 566, address: '香樟路 210 号', area: '栖云广场', community: '栖云公寓', hours: '24 小时', capacity: 20, confirm: 'both', accepts: ['bag'], code: '764031' },
  { id: 's05', name: '演示邮政网点 · 梧桐路支局', type: 'post', x: 384, y: 318, address: '梧桐路 18 号', area: '梧桐里商圈', community: '梧桐里', hours: '09:00–17:30', capacity: 80, confirm: 'both', accepts: ['bag'], code: '290544' },
  { id: 's06', name: '演示驿站 · 栖云公寓店', type: 'courier', x: 764, y: 824, address: '栖云路 9 号 2 号楼底商', area: '栖云广场', community: '栖云公寓', hours: '08:30–21:30', capacity: 40, confirm: 'both', accepts: ['bag'], code: '667120' },
  { id: 's07', name: '演示智能回收柜 · 青柠社区 2 号楼', type: 'locker', x: 204, y: 486, address: '青柠路 33 弄 2 号楼大堂', area: '梧桐里商圈', community: '青柠社区', hours: '24 小时', capacity: 24, confirm: 'self', accepts: ['bag'], code: '915308' },
  { id: 's08', name: '演示便利店 · 银杏街店', type: 'store', x: 236, y: 968, address: '银杏街 160 号', area: '澄江路商圈', community: '银杏花园', hours: '07:00–23:00', capacity: 20, confirm: 'both', accepts: ['bag'], code: '483762', closedReason: '门店装修中，预计 2 周后恢复' },
  { id: 's09', name: '演示社区回收站 · 澄江苑', type: 'community', x: 646, y: 972, address: '澄江路 88 号 物业楼旁', area: '澄江路商圈', community: '澄江苑', hours: '07:30–19:30', capacity: 30, confirm: 'self', accepts: ['bag'], code: '371459' },
  { id: 's10', name: '演示驿站 · 青柠路店', type: 'courier', x: 156, y: 244, address: '青柠路 5 号', area: '梧桐里商圈', community: '青柠社区', hours: '08:00–20:30', capacity: 40, confirm: 'both', accepts: ['bag'], code: '820693' },
  { id: 's11', name: '演示智能回收柜 · 栖云广场 B1', type: 'locker', x: 884, y: 498, address: '栖云广场 B1 层 扶梯旁', area: '栖云广场', community: '栖云公寓', hours: '10:00–22:00', capacity: 36, confirm: 'self', accepts: ['bag'], code: '146577' },
  { id: 's12', name: '演示邮政网点 · 澄江路营业厅', type: 'post', x: 896, y: 1046, address: '澄江路 300 号', area: '澄江路商圈', community: '澄江苑', hours: '09:00–17:00', capacity: 80, confirm: 'both', accepts: ['bag'], code: '598214' },
  { id: 's13', name: '演示便利店 · 梧桐路店', type: 'store', x: 524, y: 226, address: '梧桐路 2 号', area: '梧桐里商圈', community: '梧桐里', hours: '24 小时', capacity: 20, confirm: 'both', accepts: ['bag'], code: '233806' },
  { id: 's14', name: '演示社区回收站 · 梧桐里', type: 'community', x: 420, y: 828, address: '梧桐路 128 弄 活动室旁', area: '梧桐里商圈', community: '梧桐里', hours: '07:00–20:00', capacity: 30, confirm: 'self', accepts: ['bag'], code: '709441' },
  { id: 's15', name: '演示驿站 · 香樟路二店', type: 'courier', x: 764, y: 262, address: '香樟路 18 号', area: '栖云广场', community: '栖云公寓', hours: '08:00–21:00', capacity: 40, confirm: 'both', accepts: ['bag'], code: '352968' },
  { id: 's16', name: '演示智能回收柜 · 银杏花园东门', type: 'locker', x: 124, y: 826, address: '银杏街 77 号 东门', area: '梧桐里商圈', community: '银杏花园', hours: '24 小时', capacity: 24, confirm: 'self', accepts: ['bag'], code: '684130' },
]

/** Initial fill level per station. Status is derived from this, never stored. */
export const INITIAL_STATION_STATE: Record<string, { used: number; closed: boolean }> = {
  s01: { used: 12, closed: false },
  s02: { used: 6, closed: false },
  s03: { used: 26, closed: false },
  s04: { used: 5, closed: false },
  s05: { used: 30, closed: false },
  s06: { used: 40, closed: false },
  s07: { used: 20, closed: false },
  s08: { used: 4, closed: true },
  s09: { used: 8, closed: false },
  s10: { used: 15, closed: false },
  s11: { used: 3, closed: false },
  s12: { used: 22, closed: false },
  s13: { used: 17, closed: false },
  s14: { used: 10, closed: false },
  s15: { used: 9, closed: false },
  s16: { used: 24, closed: false },
}

export function statusOf(capacity: number, st: { used: number; closed: boolean } | undefined): StationStatus {
  if (!st) return 'available'
  if (st.closed) return 'closed'
  if (st.used >= capacity) return 'full'
  if (st.used / capacity >= 0.8) return 'limited'
  return 'available'
}

export function distanceTo(s: { x: number; y: number }) {
  return Math.hypot(s.x - USER_POS.x, s.y - USER_POS.y) * METERS_PER_UNIT
}

export const stationById = (id: string | undefined) => STATIONS.find((s) => s.id === id)
export const typeLabel = (t: StationType) => STATION_TYPES.find((x) => x.id === t)!.label
