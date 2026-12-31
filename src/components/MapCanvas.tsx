import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Building2, LocateFixed, Minus, Navigation, Plus } from 'lucide-react'
import { MAP_SIZE, USER_POS, typeLabel, STATUS_META, type Station, type StationStatus, type StationType } from '../data/stations'
import { Art3D, type StreetName } from './art'
import { cx, DemoTag } from './ui'

/** 网点类型对应的 3D 物件：驿站、社区回收站、智能回收柜、便利店、邮政网点 */
export const STATION_ART: Record<StationType, StreetName> = {
  courier: 'station',
  community: 'recycle',
  locker: 'locker',
  store: 'store',
  post: 'post',
}
export { Building2 }

/* 标记是白底圆片，网点状态由外圈颜色表示 */
const MARKER: Record<StationStatus, string> = {
  available: 'border-leaf',
  limited: 'border-amber',
  full: 'border-clay',
  closed: 'border-ink-3',
}

const H_ROADS = [
  { y: 140, w: 14, name: '青柠路' },
  { y: 400, w: 14, name: '梧桐路' },
  { y: 640, w: 26, name: '澄江路' },
  { y: 900, w: 14, name: '银杏街' },
  { y: 1100, w: 14, name: '' },
]
const V_ROADS = [
  { x: 100, w: 14, name: '' },
  { x: 340, w: 14, name: '香樟路' },
  { x: 600, w: 26, name: '栖云路' },
  { x: 840, w: 14, name: '' },
]

/** Deterministic building footprints so the map looks the same on every render. */
function blocks() {
  const xs = [0, ...V_ROADS.map((r) => r.x), MAP_SIZE.w]
  const ys = [0, ...H_ROADS.map((r) => r.y), MAP_SIZE.h]
  const out: { x: number; y: number; w: number; h: number }[] = []
  let seed = 7
  const rnd = () => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const x0 = xs[i] + 22
      const y0 = ys[j] + 22
      const bw = xs[i + 1] - xs[i] - 44
      const bh = ys[j + 1] - ys[j] - 44
      if (bw < 30 || bh < 30) continue
      const cols = Math.max(1, Math.round(bw / 90))
      const rows = Math.max(1, Math.round(bh / 90))
      for (let c = 0; c < cols; c++)
        for (let r = 0; r < rows; r++) {
          if (rnd() < 0.18) continue
          const cw = bw / cols
          const ch = bh / rows
          out.push({ x: x0 + c * cw + 5, y: y0 + r * ch + 5, w: cw - 10 - rnd() * 16, h: ch - 10 - rnd() * 16 })
        }
    }
  }
  return out
}

function BaseMap() {
  const footprints = useMemo(blocks, [])
  return (
    <svg width={MAP_SIZE.w} height={MAP_SIZE.h} viewBox={`0 0 ${MAP_SIZE.w} ${MAP_SIZE.h}`} className="block" aria-hidden>
      <rect width={MAP_SIZE.w} height={MAP_SIZE.h} fill="#edf3f8" />
      {footprints.map((b, i) => (
        <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx="3" fill="#e2ebf3" />
      ))}
      {/* parks and water: the only tinted areas */}
      <rect x="636" y="664" width="176" height="120" rx="14" fill="#d8e8f3" />
      <rect x="126" y="548" width="150" height="70" rx="12" fill="#d8e8f3" />
      <path d="M620-20C700 120 860 150 1020 236" fill="none" stroke="#d1e5f2" strokeWidth="46" />
      {H_ROADS.map((r) => (
        <rect key={`h${r.y}`} x="0" y={r.y - r.w / 2} width={MAP_SIZE.w} height={r.w} fill="#ffffff" />
      ))}
      {V_ROADS.map((r) => (
        <rect key={`v${r.x}`} x={r.x - r.w / 2} y="0" width={r.w} height={MAP_SIZE.h} fill="#ffffff" />
      ))}
      <g fill="#7e8fa3" fontSize="11" fontFamily="inherit">
        {H_ROADS.filter((r) => r.name).map((r) => (
          <text key={r.name} x="388" y={r.y + 4}>
            {r.name}
          </text>
        ))}
        {V_ROADS.filter((r) => r.name).map((r) => (
          <text key={r.name} x={r.x} y="520" transform={`rotate(90 ${r.x} 520)`} dy="4">
            {r.name}
          </text>
        ))}
        <text x="690" y="728">
          澄江公园
        </text>
      </g>
    </svg>
  )
}

function routePath(to: { x: number; y: number }) {
  // follow the street grid: along the main road first, then turn
  return `M${USER_POS.x} ${USER_POS.y}H${to.x}V${to.y}`
}

export interface MapStation extends Station {
  status: StationStatus
}

export function MapCanvas({
  stations,
  selectedId,
  onSelect,
  showUser = true,
  interactive = true,
  routeTo,
  focus,
  zoom: zoom0 = 0.62,
  controls = true,
  tagClass = 'bottom-3 left-3',
  className,
}: {
  stations: MapStation[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  showUser?: boolean
  interactive?: boolean
  routeTo?: { x: number; y: number } | null
  /** centre of the view; defaults to the user position */
  focus?: { x: number; y: number }
  zoom?: number
  controls?: boolean
  /** where the demo-map tag sits */
  tagClass?: string
  className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 390, h: 500 })
  const [zoom, setZoom] = useState(zoom0)
  const [center, setCenter] = useState(focus ?? USER_POS)
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setSize({ w: el.clientWidth, h: el.clientHeight })
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (focus) setCenter(focus)
  }, [focus?.x, focus?.y]) // eslint-disable-line react-hooks/exhaustive-deps

  const clamp = (c: { x: number; y: number }, z = zoom) => {
    const hw = size.w / 2 / z
    const hh = size.h / 2 / z
    return {
      x: hw * 2 >= MAP_SIZE.w ? MAP_SIZE.w / 2 : Math.max(hw, Math.min(MAP_SIZE.w - hw, c.x)),
      y: hh * 2 >= MAP_SIZE.h ? MAP_SIZE.h / 2 : Math.max(hh, Math.min(MAP_SIZE.h - hh, c.y)),
    }
  }
  const c = clamp(center)
  const tx = size.w / 2 - c.x * zoom
  const ty = size.h / 2 - c.y * zoom

  const down = (e: RPointerEvent) => {
    if (!interactive) return
    drag.current = { x: e.clientX, y: e.clientY, cx: c.x, cy: c.y, moved: false }
  }
  const move = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true
    setCenter(clamp({ x: d.cx - dx / zoom, y: d.cy - dy / zoom }))
  }
  const up = () => {
    drag.current = null
  }
  const setZ = (z: number) => {
    const nz = Math.max(0.45, Math.min(1.3, z))
    setZoom(nz)
    setCenter((p) => clamp(p, nz))
  }

  return (
    <div
      ref={ref}
      data-no-swipe={interactive || undefined}
      className={cx('relative overflow-hidden bg-[#edf3f8]', interactive && 'cursor-grab touch-none active:cursor-grabbing', className)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerLeave={up}
      onPointerCancel={up}
    >
      <div className="absolute top-0 left-0 origin-top-left will-change-transform" style={{ transform: `translate(${tx}px,${ty}px) scale(${zoom})`, width: MAP_SIZE.w, height: MAP_SIZE.h }}>
        <BaseMap />
        {routeTo && (
          <svg width={MAP_SIZE.w} height={MAP_SIZE.h} className="pointer-events-none absolute inset-0" aria-hidden>
            <path d={routePath(routeTo)} fill="none" stroke="#1d6fd6" strokeOpacity="0.18" strokeWidth="16" strokeLinejoin="round" strokeLinecap="round" />
            <path d={routePath(routeTo)} fill="none" stroke="#1d6fd6" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />
          </svg>
        )}
        {stations.map((s) => {
          const sel = s.id === selectedId
          return (
            <button
              key={s.id}
              type="button"
              aria-label={`${s.name}，${typeLabel(s.type)}，${STATUS_META[s.status].zh}`}
              aria-pressed={sel}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onSelect?.(s.id)}
              style={{ left: s.x, top: s.y, transform: `translate(-50%,-50%) scale(${(sel ? 1.25 : 1) / zoom})` }}
              className={cx(
                'absolute grid h-11 w-11 place-items-center rounded-full border-[3px] bg-card shadow-float transition-transform',
                MARKER[s.status],
                sel && 'z-10 ring-4 ring-forest/20',
                !onSelect && 'pointer-events-none',
              )}
            >
              <Art3D name={STATION_ART[s.type]} size={30} className={s.status === 'closed' ? 'opacity-60 grayscale' : undefined} />
            </button>
          )
        })}
        {showUser && (
          <div
            style={{ left: USER_POS.x, top: USER_POS.y, transform: `translate(-50%,-50%) scale(${1 / zoom})` }}
            className="pointer-events-none absolute grid h-11 w-11 place-items-center rounded-full border-2 border-white bg-ink text-white shadow-float"
            aria-label="我的位置（模拟）"
          >
            <Navigation size={18} strokeWidth={2} fill="currentColor" />
          </div>
        )}
      </div>

      <DemoTag className={cx('absolute bg-card/90', tagClass)}>演示地图 · 非真实地理数据</DemoTag>

      {controls && interactive && (
        <div className="absolute top-3 right-3 flex flex-col gap-2" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" aria-label="放大" onClick={() => setZ(zoom + 0.15)} className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card shadow-card">
            <Plus size={18} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="缩小" onClick={() => setZ(zoom - 0.15)} className="grid h-10 w-10 place-items-center rounded-full border border-line bg-card shadow-card">
            <Minus size={18} strokeWidth={1.75} />
          </button>
          <button type="button" aria-label="回到我的位置" onClick={() => setCenter(clamp(USER_POS))} className="grid h-10 w-10 place-items-center rounded-full bg-forest text-on-forest shadow-card">
            <LocateFixed size={18} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </div>
  )
}
