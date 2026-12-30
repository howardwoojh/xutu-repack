// DEMO DATA — platform-level figures are simulated for the prototype.

export const PLATFORM_TOTALS = {
  returns: 1_284_600,
  users: 386_200,
  merchants: 214,
  stations: 3_860,
  wasteKg: 142_600,
  cities: 8,
}

/** Monthly returned packages across the platform, most recent last (in 10k). */
export const PLATFORM_TREND = [5.2, 5.9, 6.4, 7.1, 8.0, 8.6, 9.8, 10.9, 11.6, 12.8, 14.1, 15.3]

export interface CityStat {
  city: string
  returns: number
  users: number
  stations: number
  /** share of delivered reusable packages that were returned */
  rate: number
}

export const CITIES: CityStat[] = [
  { city: '上海', returns: 312_400, users: 86_300, stations: 920, rate: 0.82 },
  { city: '杭州', returns: 208_900, users: 61_200, stations: 610, rate: 0.85 },
  { city: '深圳', returns: 196_300, users: 58_700, stations: 580, rate: 0.79 },
  { city: '北京', returns: 174_800, users: 55_400, stations: 540, rate: 0.76 },
  { city: '成都', returns: 132_500, users: 41_900, stations: 410, rate: 0.81 },
  { city: '广州', returns: 118_200, users: 38_600, stations: 370, rate: 0.74 },
  { city: '南京', returns: 79_600, users: 24_800, stations: 250, rate: 0.78 },
  { city: '苏州', returns: 61_900, users: 19_300, stations: 180, rate: 0.8 },
]

/**
 * Tile-grid map of the demo city: one equal tile per district, placed roughly
 * where the district sits. Not a geographic map — no borders are drawn.
 */
export const DISTRICT_TILES: { name: string; col: number; row: number; returns: number }[] = [
  { name: '嘉定', col: 1, row: 0, returns: 14_200 },
  { name: '宝山', col: 2, row: 0, returns: 17_800 },
  { name: '崇明', col: 4, row: 0, returns: 3_100 },
  { name: '青浦', col: 0, row: 1, returns: 9_600 },
  { name: '普陀', col: 1, row: 1, returns: 22_500 },
  { name: '静安', col: 2, row: 1, returns: 28_900 },
  { name: '虹口', col: 3, row: 1, returns: 16_400 },
  { name: '杨浦', col: 4, row: 1, returns: 24_700 },
  { name: '长宁', col: 1, row: 2, returns: 19_300 },
  { name: '黄浦', col: 2, row: 2, returns: 15_100 },
  { name: '浦东', col: 3, row: 2, returns: 52_600 },
  { name: '松江', col: 0, row: 3, returns: 12_800 },
  { name: '闵行', col: 1, row: 3, returns: 31_200 },
  { name: '徐汇', col: 2, row: 3, returns: 34_500 },
  { name: '金山', col: 0, row: 4, returns: 4_300 },
  { name: '奉贤', col: 2, row: 4, returns: 5_400 },
]

export const COMMUNITY_BOARD: { name: string; returns: number; households: number }[] = [
  { name: '澄江苑', returns: 412, households: 860 },
  { name: '银杏花园', returns: 388, households: 1_120 },
  { name: '梧桐里', returns: 356, households: 640 },
  { name: '栖云公寓', returns: 301, households: 520 },
  { name: '青柠社区', returns: 274, households: 780 },
  { name: '香樟雅苑', returns: 249, households: 910 },
  { name: '枫林湾', returns: 221, households: 430 },
  { name: '白鹭洲', returns: 198, households: 690 },
  { name: '月桂坊', returns: 167, households: 350 },
  { name: '松间里', returns: 139, households: 280 },
]

export const TEAM = {
  name: '梧桐里 3 号楼小队',
  goal: 12,
  reward: 50,
  members: [
    { name: '周予安', returns: 4 },
    { name: '陈一苇', returns: 3 },
    { name: '许知遥', returns: 2 },
  ],
}

export const INVITEES = [
  { id: 'f01', name: '林见川', joinedDaysAgo: 34, firstReturn: true },
  { id: 'f02', name: '沈知微', joinedDaysAgo: 6, firstReturn: false },
]
