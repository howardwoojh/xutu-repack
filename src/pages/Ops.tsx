// 运营工作台：商家端 / 快递站点运营端共用一个页面。
// 顶部切换角色与门店、站点并搜索；主区是 KPI、筛选、主视图（热力图 / 时间轴 / 分流表）；详情用底部弹层。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ChartSpline,
  Check,
  ChevronDown,
  CircleAlert,
  CircleSlash,
  Clock3,
  Droplets,
  Link2,
  PackageCheck,
  PackageSearch,
  Repeat2,
  ScanSearch,
  Search,
  SlidersHorizontal,
  Store,
  Table2,
  Truck,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react'
import { PkgThumb } from '../components/bits'
import { RAMP } from '../components/charts'
import { Btn, Card, cx, DemoTag, Empty, Field, Meter, Page, Pill, Scroll, Segmented, Sheet, Stat, toast, TopBar } from '../components/ui'
import {
  BUCKETS,
  BUCKET_START,
  DAY,
  HOUR,
  METRIC_LABEL,
  ROLE_LABEL,
  STATUSES,
  STATUS_META,
  TYPE_LABEL,
  WEEKDAYS,
  bucketLabel,
  canAct,
  cellOf,
  dayKey,
  fmtDateTime,
  fmtDay,
  fmtDur,
  fmtTime,
  heatLevel,
  heatOf,
  heatStep,
  inScope,
  isOverdue,
  lifeBlocked,
  metricMatch,
  pct,
  transitionsFrom,
  type Metric,
  type Pkg,
  type PkgEvent,
  type Role,
  type Status,
  type Transition,
} from '../ops/model'
import { HISTORY_DAYS, STATIONS, STORES, siteName, sitesFor } from '../ops/mock'
import { nowOf, useOps } from '../ops/store'

type View = 'heat' | 'timeline' | 'flow'
type Range = '7' | '14' | '30'
type SortKey = 'updated' | 'dwell' | 'life'
interface Cell {
  row: number
  col: number
}
type Panel = { kind: 'pkg'; id: string } | { kind: 'cell'; cell: Cell } | { kind: 'sites' } | { kind: 'filter' } | null

const VIEWS: { id: View; label: string }[] = [
  { id: 'heat', label: '热力图' },
  { id: 'timeline', label: '时间轴' },
  { id: 'flow', label: '分流表' },
]
const RANGES: { id: Range; label: string }[] = [
  { id: '7', label: '近 7 天' },
  { id: '14', label: '近 14 天' },
  { id: '30', label: '近 30 天' },
]
const SORTS: { id: SortKey; label: string }[] = [
  { id: 'updated', label: '最近更新' },
  { id: 'dwell', label: '停留最久' },
  { id: 'life', label: '寿命余量最少' },
]
const DEFAULT_METRIC: Record<Role, Metric> = { merchant: 'out', station: 'in' }
const PAGE = 12
const pad = (v: number) => String(v).padStart(2, '0')

const STATUS_ICON: Record<Status, typeof Truck> = {
  待绑定: Link2,
  运输中: Truck,
  待归还: Clock3,
  已归还: PackageCheck,
  待质检: ScanSearch,
  清洁中: Droplets,
  待维修: Wrench,
  可再次投放: Repeat2,
  寿命终止: CircleSlash,
}

/** 状态标签：图标 + 文字，颜色只是辅助 */
function StatusPill({ status }: { status: Status }) {
  const Icon = STATUS_ICON[status]
  return (
    <Pill tone={STATUS_META[status].tone}>
      <Icon size={13} strokeWidth={2} />
      {status}
    </Pill>
  )
}

function dueInfo(p: Pkg, now: number): { text: string; tone: 'clay' | 'amber' | 'plain' } {
  if (p.status !== '待归还' || p.dueAt === null) return { text: '—', tone: 'plain' }
  if (isOverdue(p, now)) return { text: `逾期 ${fmtDur(now - p.dueAt)}`, tone: 'clay' }
  const left = p.dueAt - now
  return { text: `剩 ${fmtDur(left)}`, tone: left < 2 * DAY ? 'amber' : 'plain' }
}
const dueClass = { clay: 'text-clay', amber: 'text-amber-ink', plain: '' }

function actorName(e: PkgEvent) {
  if (e.actor === 'system') return '系统'
  return siteName(e.actor === 'merchant' ? e.storeId : e.stationId)
}

interface Kpi {
  label: string
  value: string
  sub: string
  alert?: boolean
  go: { view: View; statuses: Status[] }
}

export function Ops() {
  const packages = useOps((s) => s.packages)
  const events = useOps((s) => s.events)
  const ticks = useOps((s) => s.ticks)
  const role = useOps((s) => s.role)
  const scopeId = useOps((s) => s.scope[s.role])
  const setRole = useOps((s) => s.setRole)
  const setScope = useOps((s) => s.setScope)
  const reset = useOps((s) => s.reset)

  const [view, setView] = useState<View>('heat')
  const [range, setRange] = useState<Range>('30')
  const [statuses, setStatuses] = useState<Status[]>([])
  const [query, setQuery] = useState('')
  const [metric, setMetric] = useState<Record<Role, Metric>>(DEFAULT_METRIC)
  const [panel, setPanel] = useState<Panel>(null)
  const mainRef = useRef<HTMLDivElement>(null)

  const now = nowOf(ticks)
  const days = Number(range)
  const q = query.trim().toUpperCase()
  const curMetric = metric[role]
  const merchant = role === 'merchant'
  const sites = sitesFor(role)
  const scopeLabel = scopeId === 'all' ? (merchant ? '全部门店' : '全部站点') : siteName(scopeId)

  /* ---------- 派生数据 ---------- */

  const scopedPkgs = useMemo(
    () => packages.filter((p) => inScope(p, role, scopeId)),
    [packages, role, scopeId],
  )
  const scopedEvents = useMemo(() => {
    const since = now - days * DAY
    return events.filter((e) => e.at >= since && inScope(e, role, scopeId))
  }, [events, role, scopeId, days, now])

  const statusCount = useMemo(() => {
    const m = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<Status, number>
    for (const p of scopedPkgs) m[p.status] += 1
    return m
  }, [scopedPkgs])

  const listPkgs = useMemo(
    () =>
      scopedPkgs.filter(
        (p) => (statuses.length === 0 || statuses.includes(p.status)) && (!q || p.id.includes(q) || (p.orderId ?? '').includes(q)),
      ),
    [scopedPkgs, statuses, q],
  )
  const listEvents = useMemo(
    () =>
      scopedEvents.filter(
        (e) => (statuses.length === 0 || statuses.includes(e.to)) && (!q || e.pkgId.includes(q) || (e.orderId ?? '').includes(q)),
      ),
    [scopedEvents, statuses, q],
  )

  const kpis = useMemo<Kpi[]>(() => {
    const count = (s: Status) => statusCount[s]
    const returns = scopedEvents.filter((e) => e.to === '已归还')
    if (role === 'merchant') {
      const overdue = scopedPkgs.filter((p) => isOverdue(p, now)).length
      const late = returns.filter((e) => e.late).length
      return [
        { label: '运输中', value: String(count('运输中')), sub: `待绑定 ${count('待绑定')} 件`, go: { view: 'flow', statuses: ['运输中'] } },
        {
          label: '待归还',
          value: String(count('待归还')),
          sub: overdue > 0 ? `其中逾期 ${overdue} 件` : '没有逾期',
          alert: overdue > 0,
          go: { view: 'flow', statuses: ['待归还'] },
        },
        {
          label: `按期归还率 · 近 ${days} 天`,
          value: pct(returns.length - late, returns.length),
          sub: `归还 ${returns.length} · 逾期 ${late}`,
          go: { view: 'timeline', statuses: ['已归还'] },
        },
        { label: '可再次投放', value: String(count('可再次投放')), sub: `寿命终止 ${count('寿命终止')} 件`, go: { view: 'flow', statuses: ['可再次投放'] } },
      ]
    }
    const stale = scopedPkgs.filter((p) => p.status === '待质检' && now - p.updatedAt > 24 * HOUR).length
    return [
      {
        label: `归还入站 · 近 ${days} 天`,
        value: String(returns.length),
        sub: `日均 ${(returns.length / days).toFixed(1)} 件`,
        go: { view: 'timeline', statuses: ['已归还'] },
      },
      {
        label: '待质检',
        value: String(count('待质检')),
        sub: stale > 0 ? `${stale} 件已等超 24 小时` : `待送检 ${count('已归还')} 件`,
        alert: stale > 0,
        go: { view: 'flow', statuses: ['已归还', '待质检'] },
      },
      {
        label: '处理中',
        value: String(count('清洁中') + count('待维修')),
        sub: `清洁 ${count('清洁中')} · 维修 ${count('待维修')}`,
        go: { view: 'flow', statuses: ['清洁中', '待维修'] },
      },
      { label: '可再次投放', value: String(count('可再次投放')), sub: `寿命终止 ${count('寿命终止')} 件`, go: { view: 'flow', statuses: ['可再次投放'] } },
    ]
  }, [role, scopedPkgs, scopedEvents, statusCount, days, now])

  const flowSummary = useMemo(() => {
    if (role === 'station') {
      const qc = scopedEvents.filter((e) => e.from === '待质检')
      const rows: [string, Status][] = [
        ['送清洁', '清洁中'],
        ['送维修', '待维修'],
        ['判定报废', '寿命终止'],
      ]
      return { title: '质检分流', total: qc.length, items: rows.map(([label, s]) => ({ label, value: qc.filter((e) => e.to === s).length })) }
    }
    const back = scopedEvents.filter((e) => e.to === '已归还')
    return { title: '归还去向', total: back.length, items: STATIONS.map((s) => ({ label: s.short, value: back.filter((e) => e.stationId === s.id).length })) }
  }, [role, scopedEvents])

  /* ---------- 操作 ---------- */

  const filterCount = range !== '30' ? 1 : 0
  const resetFilters = useCallback(() => {
    setStatuses([])
    setRange('30')
    setQuery('')
  }, [])
  const closePanel = useCallback(() => setPanel(null), [])
  const openPkg = useCallback((id: string) => setPanel({ kind: 'pkg', id }), [])
  const toggleStatus = (s: Status) => setStatuses((list) => (list.includes(s) ? list.filter((x) => x !== s) : [...list, s]))

  const panelPkg = panel?.kind === 'pkg' ? packages.find((p) => p.id === panel.id) : undefined
  const pkgEvents = useMemo(() => (panelPkg ? events.filter((e) => e.pkgId === panelPkg.id) : []), [events, panelPkg])
  const cell = panel?.kind === 'cell' ? panel.cell : null
  const cellEvents = useMemo(() => {
    if (!cell) return []
    return scopedEvents.filter((e) => {
      if (!metricMatch(e, curMetric)) return false
      const c = cellOf(e.at)
      return c.row === cell.row && c.col === cell.col
    })
  }, [scopedEvents, cell, curMetric])
  const metricTotal = useMemo(() => scopedEvents.filter((e) => metricMatch(e, curMetric)).length, [scopedEvents, curMetric])

  const SiteIcon = merchant ? Store : Warehouse

  return (
    <Page>
      <TopBar title="运营工作台" backTo="/profile" />
      <Scroll className="space-y-4 px-5 pb-6">
        {/* 角色切换 */}
        <Segmented
          items={[
            { id: 'merchant', label: ROLE_LABEL.merchant },
            { id: 'station', label: ROLE_LABEL.station },
          ]}
          value={role}
          onChange={setRole}
        />

        {/* 门店 / 站点 + 核心 KPI */}
        <Card tone="forest" className="p-5">
          <button type="button" onClick={() => setPanel({ kind: 'sites' })} className="flex w-full items-center gap-3 text-left">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-forest-2">
              <SiteIcon size={22} strokeWidth={1.5} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] text-on-forest-2">{merchant ? '当前门店' : '当前站点'}</span>
              <span className="block truncate text-[20px] leading-7">{scopeLabel}</span>
            </span>
            <span className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-forest-2 pr-3 pl-4 text-[13px]">
              切换
              <ChevronDown size={15} strokeWidth={1.75} />
            </span>
          </button>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {kpis.map((k) => (
              <button
                key={k.label}
                type="button"
                onClick={() => {
                  setStatuses(k.go.statuses)
                  setView(k.go.view)
                  mainRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }}
                className="motion-control min-w-0 rounded-inner bg-forest-2 p-4 text-left transition-transform duration-200 ease-out active:scale-[0.98]"
              >
                <span className="block truncate text-[12px] text-on-forest-2">{k.label}</span>
                <span className="num mt-2 block text-[28px] leading-none">{k.value}</span>
                <span className={cx('mt-2 flex items-center gap-1 text-[12px]', k.alert ? 'text-amber-soft' : 'text-on-forest-2')}>
                  {k.alert && <CircleAlert size={13} strokeWidth={2} className="shrink-0" />}
                  <span className="truncate">{k.sub}</span>
                </span>
              </button>
            ))}
          </div>
        </Card>

        {/* 搜索 + 筛选 */}
        <div className="flex items-center gap-2">
          <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-card px-4 shadow-card">
            <Search size={18} strokeWidth={1.6} className="shrink-0 text-ink-3" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                if (e.target.value && view === 'heat') setView('flow')
              }}
              placeholder="搜索包装编号 / 订单号"
              aria-label="搜索包装编号或订单号"
              className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
            />
            {query && (
              <button type="button" aria-label="清空搜索" onClick={() => setQuery('')} className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-mist">
                <X size={13} />
              </button>
            )}
          </label>
          <button
            type="button"
            aria-label={filterCount ? `筛选，已设置 ${filterCount} 项` : '筛选'}
            onClick={() => setPanel({ kind: 'filter' })}
            className="motion-control relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-leaf text-white transition-transform duration-200 ease-out active:scale-95"
          >
            <SlidersHorizontal size={20} strokeWidth={1.75} />
            {filterCount > 0 && (
              <span className="tnum absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-paper bg-ink px-1 text-[10px] font-medium text-white">
                {filterCount}
              </span>
            )}
          </button>
        </div>

        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5" role="group" aria-label="按状态筛选">
          <button
            type="button"
            aria-pressed={statuses.length === 0}
            onClick={() => setStatuses([])}
            className={cx(
              'h-9 shrink-0 rounded-full px-4 text-[13px] whitespace-nowrap transition',
              statuses.length === 0 ? 'bg-leaf text-white' : 'border border-line bg-card text-ink-2',
            )}
          >
            全部 {scopedPkgs.length}
          </button>
          {STATUSES.map((s) => {
            const on = statuses.includes(s)
            return (
              <button
                key={s}
                type="button"
                aria-pressed={on}
                onClick={() => toggleStatus(s)}
                className={cx(
                  'flex h-9 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] whitespace-nowrap transition',
                  on ? 'bg-leaf text-white' : 'border border-line bg-card text-ink-2',
                )}
              >
                {on && <Check size={14} strokeWidth={2.25} />}
                {s}
                <span className={cx('tnum', on ? 'text-white/80' : 'text-ink-3')}>{statusCount[s]}</span>
              </button>
            )
          })}
        </div>

        {/* 主视图 */}
        <div ref={mainRef} className="scroll-mt-2">
          <Card className="overflow-hidden">
            <div className="p-4 pb-0">
              <Segmented items={VIEWS} value={view} onChange={setView} />
            </div>
            <div className="flex items-center gap-2 px-5 pt-4">
              <span className="min-w-0 flex-1 truncate text-[12px] text-ink-3">
                {view === 'flow' ? '当前在册' : `近 ${days} 天`} · {TYPE_LABEL.bag} · {scopeLabel}
              </span>
              <DemoTag />
            </div>
            {view === 'heat' && (
              <Heat
                events={scopedEvents}
                metric={curMetric}
                onMetric={(m) => setMetric((x) => ({ ...x, [role]: m }))}
                days={days}
                selected={cell}
                onSelect={(c) => setPanel({ kind: 'cell', cell: c })}
                listFiltersActive={statuses.length > 0 || q !== ''}
              />
            )}
            {view === 'timeline' && <Timeline events={listEvents} now={now} onOpen={openPkg} onReset={resetFilters} />}
            {view === 'flow' && (
              <Flow pkgs={listPkgs} role={role} now={now} days={days} summary={flowSummary} onOpen={openPkg} onReset={resetFilters} />
            )}
          </Card>
        </div>

        <p className="px-2 text-center text-[12px] leading-5 text-ink-3">
          门店、站点、包装与流转记录均为演示数据，非真实业务。
          <br />
          数据截至 {fmtDateTime(now)}，保留近 {HISTORY_DAYS} 天记录。
          <button
            type="button"
            className="ml-1 text-ink-2 underline underline-offset-2"
            onClick={() => {
              reset()
              resetFilters()
              toast('演示数据已恢复到初始状态')
            }}
          >
            恢复初始数据
          </button>
        </p>
      </Scroll>

      {/* 底部详情弹层：一次只开一个 */}
      <Sheet open={panel !== null} onClose={closePanel}>
        {panel?.kind === 'pkg' &&
          (panelPkg ? (
            <PkgPanel key={`${panelPkg.id}:${panelPkg.status}`} pkg={panelPkg} events={pkgEvents} role={role} now={now} />
          ) : (
            <p className="py-6 text-center text-[14px] text-ink-2">没有找到这件包装。</p>
          ))}
        {panel?.kind === 'cell' && <CellPanel cell={panel.cell} events={cellEvents} total={metricTotal} role={role} metric={curMetric} days={days} onOpen={openPkg} />}
        {panel?.kind === 'sites' && (
          <div>
            <h2 className="text-[19px] font-medium">{merchant ? '选择门店' : '选择站点'}</h2>
            <p className="mt-1 text-[13px] text-ink-3">KPI、热力图、时间轴和分流表都会按所选范围统计。</p>
            <ul className="mt-3 divide-y divide-line">
              {[{ id: 'all', name: merchant ? '全部门店' : '全部站点', area: `共 ${sites.length} 个` }, ...sites].map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setScope(s.id)
                      setPanel(null)
                    }}
                    className="flex w-full items-center gap-3 py-3.5 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px]">{s.name}</span>
                      <span className="block text-[12px] text-ink-3">{s.area}</span>
                    </span>
                    {s.id === scopeId && <Check size={18} strokeWidth={2} className="shrink-0 text-leaf" />}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        {panel?.kind === 'filter' && (
          <div>
            <h2 className="text-[19px] font-medium">筛选</h2>
            <div className="mt-4 text-[13px] text-ink-3">时间范围</div>
            <div className="mt-2">
              <Segmented items={RANGES} value={range} onChange={setRange} />
            </div>
            <p className="mt-4 text-[12px] leading-5 text-ink-3">时间范围作用于按期归还率、归还入站、热力图和时间轴；分流表列出的是当前在册包装。</p>
            <div className="mt-5 flex gap-3">
              <Btn
                variant="secondary"
                size="md"
                onClick={() => {
                  setRange('30')
                }}
              >
                恢复默认
              </Btn>
              <Btn size="md" onClick={closePanel}>
                完成
              </Btn>
            </div>
          </div>
        )}
      </Sheet>
    </Page>
  )
}

/* ============ 热力图 ============ */

function Heat({
  events,
  metric,
  onMetric,
  days,
  selected,
  onSelect,
  listFiltersActive,
}: {
  events: PkgEvent[]
  metric: Metric
  onMetric: (m: Metric) => void
  days: number
  selected: Cell | null
  onSelect: (cell: Cell) => void
  listFiltersActive: boolean
}) {
  const heat = useMemo(() => heatOf(events, metric), [events, metric])
  const [asTable, setAsTable] = useState(false)
  const step = heatStep(heat.max)
  const cols = `1.75rem repeat(${BUCKETS}, minmax(0, 1fr))`

  return (
    <div className="px-5 pt-3 pb-5">
      <div className="flex items-center gap-2">
        {(['in', 'out'] as Metric[]).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={metric === m}
            onClick={() => onMetric(m)}
            className={cx('h-9 shrink-0 rounded-full px-4 text-[13px] transition', metric === m ? 'bg-ink text-white' : 'border border-line bg-card text-ink-2')}
          >
            {METRIC_LABEL[m]}
          </button>
        ))}
        <span className="flex-1" />
        <button
          type="button"
          onClick={() => setAsTable((v) => !v)}
          aria-pressed={asTable}
          aria-label={asTable ? '切换为热力图' : '切换为表格'}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink-2"
        >
          {asTable ? <ChartSpline size={16} strokeWidth={1.75} /> : <Table2 size={16} strokeWidth={1.75} />}
        </button>
      </div>

      {heat.total === 0 ? (
        <Empty icon={<PackageSearch size={26} strokeWidth={1.5} />} title="这个范围内没有记录" hint="换一个时间范围、包装类型或门店、站点再看。" />
      ) : (
        <>
          <div className="mt-4 flex items-baseline gap-1.5">
            <span className="num text-[34px] leading-none">{heat.total}</span>
            <span className="text-[13px] text-ink-2">件 · 近 {days} 天{METRIC_LABEL[metric]}</span>
          </div>
          {heat.peak && (
            <p className="mt-1.5 text-[13px] text-ink-2">
              高峰在{WEEKDAYS[heat.peak.row]} {bucketLabel(heat.peak.col)}，共 <span className="tnum text-ink">{heat.max}</span> 件
            </p>
          )}

          {asTable ? (
            <table className="tnum mt-4 w-full table-fixed text-right text-[11px]">
              <caption className="sr-only">
                近 {days} 天{METRIC_LABEL[metric]}，按星期与时段统计
              </caption>
              <thead>
                <tr className="text-ink-3">
                  <th scope="col" className="w-8 pb-2 text-left font-normal">
                    时段
                  </th>
                  {Array.from({ length: BUCKETS }, (_, col) => (
                    <th key={col} scope="col" className="pb-2 font-normal">
                      {pad(BUCKET_START + col * 2)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {heat.grid.map((cells, row) => (
                  <tr key={row} className="border-t border-line">
                    <th scope="row" className="py-2 text-left font-normal text-ink-2">
                      {WEEKDAYS[row]}
                    </th>
                    {cells.map((v, col) => (
                      <td key={col} className={cx('py-2', v === 0 && 'text-ink-3')}>
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="mt-4 grid gap-[3px]" style={{ gridTemplateColumns: cols }}>
              <span />
              {Array.from({ length: BUCKETS }, (_, col) => (
                <span key={col} className="tnum pb-0.5 text-center text-[11px] text-ink-3">
                  {pad(BUCKET_START + col * 2)}
                </span>
              ))}
              {heat.grid.map((cells, row) => [
                <span key={`l${row}`} className="flex items-center text-[11px] text-ink-2">
                  {WEEKDAYS[row]}
                </span>,
                ...cells.map((v, col) => {
                  const on = selected?.row === row && selected.col === col
                  const level = heatLevel(v, heat.max)
                  return (
                    <button
                      key={`${row}-${col}`}
                      type="button"
                      aria-label={`${WEEKDAYS[row]} ${bucketLabel(col)}，${v} 件`}
                      onClick={() => onSelect({ row, col })}
                      className={cx('h-7 rounded-md', level === 0 && 'bg-mist', on && 'ring-2 ring-ink ring-offset-1 ring-offset-card')}
                      style={level > 0 ? { background: RAMP[level - 1] } : undefined}
                    />
                  )
                }),
              ])}
            </div>
          )}

          <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-ink-3">
            <span className="tnum inline-flex items-center gap-1">
              <span className="h-3 w-3 rounded-[4px] bg-mist" aria-hidden />0
            </span>
            {RAMP.map((color, i) => (
              <span key={color} className="tnum inline-flex items-center gap-1">
                <span className="h-3 w-3 rounded-[4px]" style={{ background: color }} aria-hidden />
                {i === 4 ? `${i * step + 1}+` : step === 1 ? i + 1 : `${i * step + 1}–${(i + 1) * step}`}
              </span>
            ))}
          </div>
          <p className="mt-2 text-[12px] leading-5 text-ink-3">
            列为起始时刻，每格 2 小时。点格子查看该时段明细。
            {listFiltersActive && '状态筛选和搜索只作用于时间轴与分流表。'}
          </p>
        </>
      )}
    </div>
  )
}

/* ============ 时间轴 ============ */

function Timeline({ events, now, onOpen, onReset }: { events: PkgEvent[]; now: number; onOpen: (id: string) => void; onReset: () => void }) {
  const [shown, setShown] = useState(PAGE)
  useEffect(() => setShown(PAGE), [events])

  const groups = useMemo(() => {
    const out: { key: string; at: number; items: PkgEvent[] }[] = []
    for (const e of events.slice(0, shown)) {
      const key = dayKey(e.at)
      const last = out[out.length - 1]
      if (last && last.key === key) last.items.push(e)
      else out.push({ key, at: e.at, items: [e] })
    }
    return out
  }, [events, shown])

  if (events.length === 0)
    return (
      <Empty
        icon={<PackageSearch size={26} strokeWidth={1.5} />}
        title="没有符合条件的流转记录"
        hint="放宽状态筛选或清空搜索后再看。"
        action={
          <Btn size="sm" variant="secondary" onClick={onReset}>
            重置筛选
          </Btn>
        }
      />
    )

  return (
    <div className="pt-3 pb-5">
      <p className="px-5 text-[13px] text-ink-2">
        共 <span className="tnum text-ink">{events.length}</span> 条流转记录，按时间倒序
      </p>
      {groups.map((g) => (
        <section key={g.key} className="mt-4">
          <h3 className="mx-5 rounded-full bg-mist px-3 py-1.5 text-[12px] text-ink-2">{fmtDay(g.at, now)}</h3>
          <ol className="mt-1">
            {g.items.map((e, i) => (
              <li key={e.id}>
                <button type="button" onClick={() => onOpen(e.pkgId)} className="flex w-full gap-3 px-5 text-left">
                  <span className="tnum w-9 shrink-0 pt-3.5 text-[12px] text-ink-3">{fmtTime(e.at)}</span>
                  <span className="relative w-2.5 shrink-0" aria-hidden>
                    {i < g.items.length - 1 && <span className="absolute top-5 bottom-[-1.25rem] left-1/2 w-0 -translate-x-1/2 border-l-2 border-dotted border-line" />}
                    <span className="absolute top-[17px] left-0 h-2.5 w-2.5 rounded-full border-2 border-leaf bg-card" />
                  </span>
                  <span className="min-w-0 flex-1 py-3">
                    <span className="flex items-center justify-between gap-2">
                      <span className="num truncate text-[17px] leading-6">{e.pkgId}</span>
                      <StatusPill status={e.to} />
                    </span>
                    <span className="mt-0.5 flex items-center gap-1 truncate text-[12px] text-ink-3">
                      {e.from}
                      <ArrowRight size={11} className="shrink-0" />
                      <span className="truncate">
                        {e.to} · {actorName(e)}
                        {e.late ? ' · 逾期归还' : ''}
                      </span>
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      ))}
      {shown < events.length && (
        <div className="mt-3 px-5">
          <Btn variant="secondary" size="md" onClick={() => setShown((v) => v + PAGE)}>
            再看 {Math.min(PAGE, events.length - shown)} 条
          </Btn>
        </div>
      )}
    </div>
  )
}

/* ============ 分流表 ============ */

function Flow({
  pkgs,
  role,
  now,
  days,
  summary,
  onOpen,
  onReset,
}: {
  pkgs: Pkg[]
  role: Role
  now: number
  days: number
  summary: { title: string; total: number; items: { label: string; value: number }[] }
  onOpen: (id: string) => void
  onReset: () => void
}) {
  const [sort, setSort] = useState<SortKey>('updated')
  const [shown, setShown] = useState(PAGE)
  useEffect(() => setShown(PAGE), [pkgs.length, sort, role])

  const sorted = useMemo(() => {
    const list = [...pkgs]
    if (sort === 'updated') list.sort((a, b) => b.updatedAt - a.updatedAt)
    if (sort === 'dwell') list.sort((a, b) => a.updatedAt - b.updatedAt)
    if (sort === 'life') list.sort((a, b) => a.maxCycles - a.cycles - (b.maxCycles - b.cycles))
    return list
  }, [pkgs, sort])
  const merchant = role === 'merchant'
  const top = Math.max(1, ...summary.items.map((x) => x.value))

  return (
    <div className="pt-3 pb-5">
      {/* 分流概览 */}
      <div className="mx-5 rounded-inner bg-paper p-4">
        <div className="flex items-baseline justify-between">
          <h3 className="text-[14px] font-medium">
            {summary.title} · 近 {days} 天
          </h3>
          <span className="tnum text-[12px] text-ink-3">共 {summary.total} 件</span>
        </div>
        <ul className="mt-3 space-y-2.5">
          {summary.items.map((it) => (
            <li key={it.label} className="flex items-center gap-3 text-[12px]">
              <span className="w-[4.5rem] shrink-0 truncate text-ink-2">{it.label}</span>
              <span className="min-w-0 flex-1">
                <Meter value={it.value} max={top} />
              </span>
              <span className="tnum w-[4.75rem] shrink-0 text-right">
                {it.value} <span className="text-ink-3">{pct(it.value, summary.total)}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="no-scrollbar mt-4 flex gap-2 overflow-x-auto px-5" role="group" aria-label="排序">
        {SORTS.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={sort === s.id}
            onClick={() => setSort(s.id)}
            className={cx('h-8 shrink-0 rounded-full px-3 text-[12px] whitespace-nowrap transition', sort === s.id ? 'bg-ink text-white' : 'border border-line bg-card text-ink-2')}
          >
            {s.label}
          </button>
        ))}
      </div>

      {sorted.length === 0 ? (
        <Empty
          icon={<PackageSearch size={26} strokeWidth={1.5} />}
          title="没有符合条件的包装"
          hint="放宽状态筛选或清空搜索后再看。"
          action={
            <Btn size="sm" variant="secondary" onClick={onReset}>
              重置筛选
            </Btn>
          }
        />
      ) : (
        <>
          <p className="mt-3 px-5 text-[13px] text-ink-2">
            共 <span className="tnum text-ink">{sorted.length}</span> 件包装
          </p>
          <ul className="mt-1 divide-y divide-line px-5">
            {sorted.slice(0, shown).map((p) => {
              const due = dueInfo(p, now)
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => onOpen(p.id)} className="flex w-full items-center gap-3 py-3.5 text-left">
                    <PkgThumb type={p.type} size={44} />
                    <span className="min-w-0 flex-1">
                      <span className="num block truncate text-[17px] leading-6">{p.id}</span>
                      <span className="block truncate text-[12px] text-ink-3">
                        循环 {p.cycles}/{p.maxCycles} ·{' '}
                        {merchant ? (
                          due.text !== '—' ? (
                            <span className={dueClass[due.tone]}>{due.text}</span>
                          ) : (
                            siteName(p.stationId)
                          )
                        ) : (
                          `停留 ${fmtDur(now - p.updatedAt)}`
                        )}
                      </span>
                    </span>
                    <StatusPill status={p.status} />
                  </button>
                </li>
              )
            })}
          </ul>
          {shown < sorted.length && (
            <div className="mt-3 px-5">
              <Btn variant="secondary" size="md" onClick={() => setShown((v) => v + PAGE)}>
                再看 {Math.min(PAGE, sorted.length - shown)} 件
              </Btn>
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* ============ 弹层：包装详情 ============ */

function PkgPanel({ pkg, events, role, now }: { pkg: Pkg; events: PkgEvent[]; role: Role; now: number }) {
  const act = useOps((s) => s.act)
  const setRole = useOps((s) => s.setRole)
  const [confirmEnd, setConfirmEnd] = useState<Transition | null>(null)
  const options = transitionsFrom(pkg.status)
  const due = dueInfo(pkg, now)
  const primary = options.find((t) => canAct(t, role) && !lifeBlocked(pkg, t) && t.to !== '寿命终止')
  const shown = events.slice(0, 8)
  const worn = pkg.cycles >= pkg.maxCycles && pkg.status !== '寿命终止'

  const run = (t: Transition) => {
    const res = act(pkg.id, t.to)
    toast(res.ok ? `${pkg.id} 已更新为「${t.to}」` : res.reason)
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <PkgThumb type={pkg.type} size={52} />
        <div className="min-w-0 flex-1">
          <h2 className="num truncate text-[22px] leading-7">{pkg.id}</h2>
          <p className="truncate text-[13px] text-ink-3">
            {TYPE_LABEL[pkg.type]} · 归属 {siteName(pkg.storeId)}
          </p>
        </div>
        <StatusPill status={pkg.status} />
      </div>
      <p className="mt-3 text-[13px] text-ink-2">{STATUS_META[pkg.status].hint}</p>

      <div className="mt-4 rounded-inner bg-paper p-4">
        <div className="flex items-baseline justify-between text-[12px]">
          <span className="text-ink-3">循环次数 / 设计寿命</span>
          <span className="tnum text-ink">
            {pkg.cycles} / {pkg.maxCycles} 次
          </span>
        </div>
        <div className="mt-2">
          <Meter value={pkg.cycles} max={pkg.maxCycles} tone={worn ? 'clay' : 'leaf'} />
        </div>
        {worn && <p className="mt-2 text-[12px] text-clay">已达设计寿命，下次质检只能判定寿命终止。</p>}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4">
        <Field label="关联订单">
          <span className="tnum">{pkg.orderId ?? '—'}</span>
        </Field>
        <Field label="归还期限">
          <span className={dueClass[due.tone]}>{due.text}</span>
        </Field>
        <Field label="最近站点">{siteName(pkg.stationId)}</Field>
        <Field label="质检结论">{pkg.qc ?? '—'}</Field>
        <Field label="最近更新">
          <span className="tnum">{fmtDateTime(pkg.updatedAt)}</span>
        </Field>
        <Field label="当前状态停留">{fmtDur(now - pkg.updatedAt)}</Field>
      </div>

      <h3 className="mt-6 text-[15px] font-medium">下一步</h3>
      {options.length === 0 ? (
        <p className="mt-2 text-[13px] text-ink-2">这件包装已退出循环，没有后续操作。</p>
      ) : confirmEnd ? (
        <div className="mt-3 rounded-inner bg-clay-soft p-4">
          <p className="text-[14px] font-medium text-ink">确认把 {pkg.id} 判定为寿命终止？</p>
          <p className="mt-1 text-[12px] text-ink-2">寿命终止后包装退出循环，不能恢复。</p>
          <div className="mt-3 flex gap-3">
            <Btn variant="secondary" size="md" onClick={() => setConfirmEnd(null)}>
              取消
            </Btn>
            <Btn variant="danger" size="md" onClick={() => run(confirmEnd)}>
              确认报废
            </Btn>
          </div>
        </div>
      ) : (
        <ul className="mt-3 space-y-3">
          {options.map((t) => {
            const allowed = canAct(t, role)
            const blocked = lifeBlocked(pkg, t)
            const ending = t.to === '寿命终止'
            return (
              <li key={t.to}>
                <Btn
                  size="md"
                  variant={ending ? 'danger' : t === primary ? 'primary' : 'secondary'}
                  disabled={!allowed || blocked}
                  onClick={() => (ending ? setConfirmEnd(t) : run(t))}
                >
                  {t.label}
                </Btn>
                {t.actor === 'system' && <p className="mt-1.5 text-center text-[12px] text-ink-3">演示用，实际由收件人签收自动触发</p>}
                {!allowed && t.actor !== 'system' && (
                  <p className="mt-1.5 text-center text-[12px] text-ink-2">
                    需由{ROLE_LABEL[t.actor]}执行。
                    <button type="button" onClick={() => setRole(t.actor as Role)} className="ml-1 font-medium text-leaf">
                      切换到{ROLE_LABEL[t.actor]}
                    </button>
                  </p>
                )}
                {allowed && blocked && <p className="mt-1.5 text-center text-[12px] text-ink-2">已达设计寿命，不能再次清洁或维修。</p>}
              </li>
            )
          })}
        </ul>
      )}

      <h3 className="mt-6 text-[15px] font-medium">流转记录</h3>
      {shown.length === 0 ? (
        <p className="mt-2 text-[13px] text-ink-2">近 {HISTORY_DAYS} 天没有流转记录。</p>
      ) : (
        <ol className="mt-3">
          {shown.map((e, i) => (
            <li key={e.id} className="flex gap-3">
              <span className="relative w-2.5 shrink-0" aria-hidden>
                {i < shown.length - 1 && <span className="absolute top-3 bottom-0 left-1/2 w-0 -translate-x-1/2 border-l-2 border-dotted border-line" />}
                <span className={cx('absolute top-1.5 left-0 h-2.5 w-2.5 rounded-full border-2 border-leaf', i === 0 ? 'bg-leaf' : 'bg-card')} />
              </span>
              <div className="min-w-0 flex-1 pb-4">
                <p className="flex items-baseline justify-between gap-2 text-[14px]">
                  <span>
                    {e.to}
                    {e.late && <span className="ml-1.5 text-[12px] text-clay">逾期归还</span>}
                  </span>
                  <span className="tnum shrink-0 text-[12px] text-ink-3">{fmtDateTime(e.at)}</span>
                </p>
                <p className="mt-0.5 truncate text-[12px] text-ink-3">
                  {actorName(e)} · {e.note}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
      {events.length > shown.length && <p className="text-[12px] text-ink-3">更早的 {events.length - shown.length} 条记录未展示。</p>}
    </div>
  )
}

/* ============ 弹层：热力图时段 ============ */

function CellPanel({
  cell,
  events,
  total,
  role,
  metric,
  days,
  onOpen,
}: {
  cell: Cell
  events: PkgEvent[]
  total: number
  role: Role
  metric: Metric
  days: number
  onOpen: (id: string) => void
}) {
  // 发出看“哪些门店发的”；归还时商家看“还到哪些站点”，站点看“来自哪些门店”
  const byStore = role === 'station' || metric === 'out'
  const list = (byStore ? STORES : STATIONS)
    .map((s) => ({ label: s.short, value: events.filter((e) => (byStore ? e.storeId : e.stationId) === s.id).length }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value)

  return (
    <div>
      <h2 className="text-[19px] font-medium">
        {WEEKDAYS[cell.row]} {bucketLabel(cell.col)}
      </h2>
      <p className="mt-1 text-[13px] text-ink-3">
        {METRIC_LABEL[metric]} · 近 {days} 天合计
      </p>
      {events.length === 0 ? (
        <p className="mt-5 pb-4 text-[14px] text-ink-2">这个时段没有{METRIC_LABEL[metric]}记录。</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 rounded-inner bg-paper p-4">
            <Stat label={METRIC_LABEL[metric]} value={events.length} unit="件" />
            <Stat label="占范围内" value={pct(events.length, total)} />
          </div>

          <h3 className="mt-5 text-[15px] font-medium">{byStore ? (metric === 'out' ? '发出门店' : '来源门店') : '归还站点'}</h3>
          <ul className="mt-3 space-y-3">
            {list.map((x) => (
              <li key={x.label}>
                <div className="flex items-baseline justify-between text-[13px]">
                  <span>{x.label}</span>
                  <span className="tnum text-ink-2">
                    {x.value} 件 · {pct(x.value, events.length)}
                  </span>
                </div>
                <div className="mt-1.5">
                  <Meter value={x.value} max={list[0].value} />
                </div>
              </li>
            ))}
          </ul>

          <h3 className="mt-5 text-[15px] font-medium">最近记录</h3>
          <ul className="mt-1 divide-y divide-line">
            {events.slice(0, 5).map((e) => (
              <li key={e.id}>
                <button type="button" onClick={() => onOpen(e.pkgId)} className="flex w-full items-center justify-between gap-3 py-3 text-left">
                  <span className="min-w-0">
                    <span className="num block truncate text-[16px] leading-5">{e.pkgId}</span>
                    <span className="block truncate text-[12px] text-ink-3">{actorName(e)}</span>
                  </span>
                  <span className="tnum shrink-0 text-[12px] text-ink-3">{fmtDateTime(e.at)}</span>
                </button>
              </li>
            ))}
          </ul>
          {events.length > 5 && <p className="mt-2 text-[12px] text-ink-3">另有 {events.length - 5} 条，可在时间轴查看。</p>}
        </>
      )}
    </div>
  )
}
