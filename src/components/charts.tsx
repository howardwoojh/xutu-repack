import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { Table2, ChartSpline } from 'lucide-react'
import { cx, DemoTag } from './ui'
import { n } from '../lib/format'

/* Chart tokens. Marks carry colour; all text stays in ink tokens. */
const SERIES = '#1d6fd6' // validated: 3:1+ on white, inside the lightness band
const GRID = '#eef2f7'
const INK2 = '#5b6f87'
/** one-hue ordinal ramp, validated light -> dark against a white surface */
export const RAMP = ['#8fb8ec', '#5f9ae3', '#1d6fd6', '#17559f', '#103a6e']
const RAMP_TEXT = ['#112b4a', '#112b4a', '#ffffff', '#ffffff', '#ffffff']

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(320)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function niceMax(v: number) {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const m = v / p
  const step = m <= 1 ? 1 : m <= 2 ? 2 : m <= 4 ? 4 : m <= 5 ? 5 : m <= 8 ? 8 : 10
  return step * p
}

/** Card chrome shared by every chart: title, demo tag, chart/table switch. */
export function ChartCard({
  title,
  subtitle,
  children,
  table,
  demo = true,
  footer,
}: {
  title: string
  subtitle?: string
  children: ReactNode
  /** the table-view twin: every plotted value, readable without hovering */
  table: { head: string[]; rows: (string | number)[][] }
  demo?: boolean
  footer?: ReactNode
}) {
  const [asTable, setAsTable] = useState(false)
  return (
    <section className="rounded-card bg-card p-5 shadow-card">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-medium">{title}</h3>
            {demo && <DemoTag />}
          </div>
          {subtitle && <p className="mt-1 text-[12px] text-ink-3">{subtitle}</p>}
        </div>
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          aria-label={asTable ? '切换为图表' : '切换为表格'}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink-2"
        >
          {asTable ? <ChartSpline size={16} strokeWidth={1.75} /> : <Table2 size={16} strokeWidth={1.75} />}
        </button>
      </div>
      <div className="mt-4">
        {asTable ? (
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-ink-3">
                {table.head.map((h, i) => (
                  <th key={h} className={cx('pb-2 font-normal', i > 0 && 'text-right')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  {r.map((c, j) => (
                    <td key={j} className={cx('py-2', j > 0 && 'tnum text-right')}>
                      {typeof c === 'number' ? n(c) : c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          children
        )}
      </div>
      {footer && <div className="mt-3 text-[12px] leading-5 text-ink-3">{footer}</div>}
    </section>
  )
}

/** Single-series trend line with crosshair + tooltip (pointer and keyboard). */
export function LineChart({ points, unit, height = 176 }: { points: { label: string; value: number }[]; unit: string; height?: number }) {
  const [ref, W] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pad = { l: 30, r: 34, t: 14, b: 24 }
  const iw = Math.max(10, W - pad.l - pad.r)
  const ih = height - pad.t - pad.b
  const max = niceMax(Math.max(...points.map((p) => p.value)))
  const x = (i: number) => pad.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw)
  const y = (v: number) => pad.t + ih - (v / max) * ih
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('')
  const area = `${line}L${x(points.length - 1).toFixed(1)} ${pad.t + ih}L${x(0).toFixed(1)} ${pad.t + ih}Z`
  const ticks = [0, max / 2, max]
  const last = points.length - 1
  const every = Math.ceil(points.length / 6)

  const nearest = (clientX: number) => {
    const rect = ref.current!.getBoundingClientRect()
    const rel = (clientX - rect.left - pad.l) / iw
    return Math.max(0, Math.min(last, Math.round(rel * last)))
  }
  const onMove = (e: RPointerEvent) => setHover(nearest(e.clientX))
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') setHover((h) => Math.min(last, (h ?? -1) + 1))
    if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? last + 1) - 1))
    if (e.key === 'Escape') setHover(null)
  }
  const fmt = (v: number) => (Number.isInteger(v) ? n(v) : v.toFixed(1))
  const h = hover ?? null

  return (
    <div
      ref={ref}
      className="relative touch-pan-y outline-none select-none focus-visible:ring-2 focus-visible:ring-leaf"
      tabIndex={0}
      role="img"
      aria-label={`趋势图，${points.length} 个数据点，最新值 ${fmt(points[last].value)} ${unit}。可用左右方向键逐点查看。`}
      onPointerMove={onMove}
      onPointerDown={onMove}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKey}
      onBlur={() => setHover(null)}
    >
      <svg width={W} height={height} className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth="1" />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill={INK2} className="tnum">
              {fmt(t)}
            </text>
          </g>
        ))}
        {points.map((p, i) =>
          (i % every === 0 && last - i >= every) || i === last ? (
            <text key={p.label} x={x(i)} y={height - 6} textAnchor={i === last ? 'end' : i === 0 ? 'start' : 'middle'} fontSize="11" fill={INK2}>
              {p.label}
            </text>
          ) : null,
        )}
        <path d={area} fill={SERIES} opacity="0.1" />
        <path d={line} fill="none" stroke={SERIES} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        {h != null && <line x1={x(h)} x2={x(h)} y1={pad.t} y2={pad.t + ih} stroke={INK2} strokeWidth="1" />}
        {/* end marker + the one direct label */}
        <circle cx={x(last)} cy={y(points[last].value)} r="5" fill={SERIES} stroke="#fff" strokeWidth="2" />
        {h == null && (
          <text x={x(last) + 9} y={y(points[last].value) + 4} fontSize="12" fill="#112b4a" fontWeight="500">
            {fmt(points[last].value)}
          </text>
        )}
        {h != null && <circle cx={x(h)} cy={y(points[h].value)} r="5" fill={SERIES} stroke="#fff" strokeWidth="2" />}
      </svg>
      {h != null && (
        <div
          className="pointer-events-none absolute top-0 z-10 rounded-xl bg-ink px-3 py-2 text-white shadow-float"
          style={{ left: Math.max(0, Math.min(W - 112, x(h) - 56)), width: 112 }}
        >
          <div className="text-[15px] font-medium">
            {fmt(points[h].value)} <span className="text-[11px] font-normal opacity-70">{unit}</span>
          </div>
          <div className="text-[11px] opacity-70">{points[h].label}</div>
        </div>
      )}
    </div>
  )
}

/** Ring meter: fill + a lighter step of the same ramp as the track. */
export function Ring({ value, max, size = 148, stroke = 12, children, label }: { value: number; max: number; size?: number; stroke?: number; children: ReactNode; label: string }) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#dcecf9" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={SERIES}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          className="transition-[stroke-dasharray] duration-700"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  )
}

/** Ranked bars: one series, one colour, value at the tip. */
export function RankBars({ rows, unit, highlight }: { rows: { name: string; value: number; detail?: string }[]; unit: string; highlight?: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const max = Math.max(...rows.map((r) => r.value))
  return (
    <ol className="space-y-1">
      {rows.map((r, i) => (
        <li key={r.name}>
          <button
            type="button"
            onClick={() => setOpen(open === r.name ? null : r.name)}
            aria-expanded={open === r.name}
            className="group flex w-full items-center gap-3 rounded-xl py-1.5 text-left hover:bg-paper focus-visible:bg-paper"
          >
            <span className="tnum w-4 text-[12px] text-ink-3">{i + 1}</span>
            <span className={cx('w-10 shrink-0 text-[13px]', r.name === highlight && 'font-medium')}>{r.name}</span>
            <span className="flex min-w-0 flex-1 items-center gap-2">
              <span className="rounded-r-[4px] bg-leaf transition group-hover:opacity-80" style={{ width: `${(r.value / max) * 100}%`, height: 10, maxWidth: 'calc(100% - 64px)' }} />
              <span className="tnum shrink-0 text-[12px] text-ink">
                {n(r.value)}
                <span className="sr-only"> {unit}</span>
              </span>
            </span>
          </button>
          {open === r.name && r.detail && <p className="ml-7 pb-2 text-[12px] text-ink-3">{r.detail}</p>}
        </li>
      ))}
    </ol>
  )
}

/** Tile-grid map: equal tiles per district, one-hue ordinal ramp, legend + tap readout. */
export function TileMap({ tiles, unit }: { tiles: { name: string; col: number; row: number; value: number }[]; unit: string }) {
  const [sel, setSel] = useState<string | null>(null)
  const cols = Math.max(...tiles.map((t) => t.col)) + 1
  const rows = Math.max(...tiles.map((t) => t.row)) + 1
  const sorted = [...tiles].map((t) => t.value).sort((a, b) => a - b)
  // quantile breaks -> five ordered classes
  const breaks = [0.2, 0.4, 0.6, 0.8].map((q) => sorted[Math.floor(q * (sorted.length - 1))])
  const cls = (v: number) => breaks.filter((b) => v > b).length
  const picked = tiles.find((t) => t.name === sel)
  const bounds = [sorted[0], ...breaks, sorted[sorted.length - 1]]
  const short = (v: number) => (v >= 10_000 ? `${(v / 10_000).toFixed(1)}万` : n(v))

  return (
    <div>
      <div className="grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)` }}>
        {tiles.map((t) => {
          const k = cls(t.value)
          return (
            <button
              key={t.name}
              type="button"
              onClick={() => setSel(t.name)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && setSel(t.name)}
              aria-label={`${t.name}区，${n(t.value)} ${unit}`}
              aria-pressed={sel === t.name}
              style={{ gridColumn: t.col + 1, gridRow: t.row + 1, background: RAMP[k], color: RAMP_TEXT[k] }}
              className={cx('aspect-[5/4] rounded-[6px] text-[12px] transition', sel === t.name && 'outline-2 outline-offset-1 outline-ink')}
            >
              {t.name}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex min-h-9 items-center justify-between gap-3">
        <div className="text-[13px]" aria-live="polite">
          {picked ? (
            <>
              <span className="font-medium">{n(picked.value)}</span> <span className="text-ink-3">{unit} · {picked.name}区</span>
            </>
          ) : (
            <span className="text-ink-3">点按区块查看数值</span>
          )}
        </div>
        <div className="shrink-0">
          <div className="flex gap-[2px]">
            {RAMP.map((c) => (
              <span key={c} className="h-2 w-6 first:rounded-l-full last:rounded-r-full" style={{ background: c }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-ink-3">
            <span>{short(bounds[0])}</span>
            <span>{short(bounds[bounds.length - 1])}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
