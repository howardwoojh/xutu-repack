import { DAY } from './rules'

export const n = (v: number) => v.toLocaleString('zh-CN')

export function kg(g: number) {
  if (g < 1000) return { value: n(g), unit: 'g' }
  return { value: (g / 1000).toFixed(g < 10_000 ? 2 : 1), unit: 'kg' }
}

export function compact(v: number) {
  if (v >= 100_000_000) return `${(v / 100_000_000).toFixed(1)} 亿`
  if (v >= 10_000) return `${(v / 10_000).toFixed(1)} 万`
  return n(v)
}

const pad = (v: number) => String(v).padStart(2, '0')

export function date(ts: number) {
  const d = new Date(ts)
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
}
export function monthDay(ts: number) {
  const d = new Date(ts)
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`
}
export function dateTime(ts: number) {
  const d = new Date(ts)
  return `${date(ts)} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export function monthLabel(ts: number) {
  const d = new Date(ts)
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月`
}

export function ago(ts: number, now = Date.now()) {
  const diff = now - ts
  if (diff < 60_000) return '刚刚'
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`
  if (diff < DAY) return `${Math.floor(diff / 3_600_000)} 小时前`
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} 天前`
  return date(ts)
}

export function distance(m: number) {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`
}
export function walkMin(m: number) {
  return Math.max(1, Math.round(m / 75))
}
