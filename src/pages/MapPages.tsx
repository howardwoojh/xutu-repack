import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Clock, Heart, List, Map as MapIcon, MapPin, MapPinOff, Navigation, Search, X } from 'lucide-react'
import { StationCard, useDistance, useFlow } from '../components/bits'
import { Street3D, type Art3DName } from '../components/art'
import { MapCanvas, STATION_ART, type MapStation } from '../components/MapCanvas'
import { Btn, Chips, cx, DemoTag, Empty, IconBtn, Page, Scroll, Segmented, Sheet, SlideBtn, StationPill, Thumb, toast, TopBar } from '../components/ui'
import { DEMO_CITY, STATIONS, STATION_TYPES, STATUS_META, statusOf, stationById, typeLabel, type StationType } from '../data/stations'
import { CITIES } from '../data/platform'
import { distance, walkMin } from '../lib/format'
import { assetUrl } from '../lib/assets'
import { useStore } from '../store/useStore'

export function useMapStations(): MapStation[] {
  const stationState = useStore((s) => s.stationState)
  return useMemo(() => STATIONS.map((s) => ({ ...s, status: statusOf(s.capacity, stationState[s.id]) })), [stationState])
}

const STATUS_ORDER = { available: 0, limited: 1, full: 2, closed: 3 }

function LocationSheet() {
  const granted = useStore((s) => s.locationGranted)
  const setLocation = useStore((s) => s.setLocation)
  return (
    <Sheet open={granted === null} dismissable={false}>
      <Thumb tone="leaf" size={56}>
        <MapPin size={24} strokeWidth={1.6} />
      </Thumb>
      <h2 className="mt-4 text-[20px] font-medium">允许续途使用你的位置？</h2>
      <p className="mt-2 text-[14px] leading-6 text-ink-2">用于显示你与回收网点的距离，并按远近排序。位置只在本机使用。</p>
      <div className="mt-3">
        <DemoTag>原型使用固定的模拟位置，不读取真实定位</DemoTag>
      </div>
      <div className="mt-6 space-y-3">
        <Btn onClick={() => setLocation(true)}>允许使用位置</Btn>
        <Btn variant="secondary" onClick={() => setLocation(false)}>
          暂不允许
        </Btn>
      </div>
    </Sheet>
  )
}

export function MapPage() {
  const all = useMapStations()
  const granted = useStore((s) => s.locationGranted)
  const setLocation = useStore((s) => s.setLocation)
  const dist = useDistance()
  const [view, setView] = useState<'map' | 'list'>('map')
  const [type, setType] = useState<'all' | StationType>('all')
  const [sort, setSort] = useState<'distance' | 'status'>('distance')
  const [selectedId, setSelectedId] = useState<string | null>('s01')

  const stations = useMemo(() => {
    const list = all.filter((s) => type === 'all' || s.type === type)
    return [...list].sort((a, b) => {
      if (sort === 'status' && STATUS_ORDER[a.status] !== STATUS_ORDER[b.status]) return STATUS_ORDER[a.status] - STATUS_ORDER[b.status]
      const da = dist(a)
      const db = dist(b)
      return da != null && db != null ? da - db : a.name.localeCompare(b.name, 'zh-CN')
    })
  }, [all, type, sort, granted]) // eslint-disable-line react-hooks/exhaustive-deps

  const selected = stations.find((s) => s.id === selectedId) ?? null
  const selDist = selected ? dist(selected) : null

  return (
    <Page>
      <div className="shrink-0 space-y-3 px-5 pt-2 pb-3">
        <div className="flex items-center gap-2">
          <Link to="/map/search" className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-card px-4 text-[14px] text-ink-3 shadow-card">
            <Search size={18} strokeWidth={1.6} />
            <span className="truncate">搜索城市、地址、小区、商圈</span>
          </Link>
          <IconBtn label="收藏的网点" to="/favorites" className="h-12 w-12">
            <Heart size={19} strokeWidth={1.6} />
          </IconBtn>
          <IconBtn label={view === 'map' ? '切换为列表' : '切换为地图'} tone="forest" onClick={() => setView(view === 'map' ? 'list' : 'map')} className="h-12 w-12">
            {view === 'map' ? <List size={19} strokeWidth={1.75} /> : <MapIcon size={19} strokeWidth={1.75} />}
          </IconBtn>
        </div>
        <Chips items={[{ id: 'all' as const, label: '全部' }, ...STATION_TYPES]} value={type} onChange={setType} className="-mx-5 px-5" />
      </div>

      {granted === false && (
        <div className="mx-5 mb-3 flex shrink-0 items-center gap-3 rounded-2xl bg-mist px-4 py-3">
          <MapPinOff size={18} strokeWidth={1.6} className="shrink-0 text-ink-2" />
          <span className="flex-1 text-[13px] text-ink-2">未授权位置，无法显示距离</span>
          <button type="button" className="text-[13px] font-medium text-forest" onClick={() => setLocation(true)}>
            开启
          </button>
        </div>
      )}

      {view === 'map' ? (
        <div className="relative min-h-0 flex-1">
          <MapCanvas stations={stations} selectedId={selectedId} onSelect={setSelectedId} showUser={!!granted} className="h-full" />
          {selected && (
            <div className="animate-fade absolute inset-x-4 bottom-12 rounded-card bg-card p-4 shadow-float">
              <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[16px] font-medium">{selected.name}</div>
                  <div className="mt-0.5 truncate text-[13px] text-ink-3">
                    {typeLabel(selected.type)}
                    {selDist != null && ` · ${distance(selDist)} · 步行约 ${walkMin(selDist)} 分钟`}
                  </div>
                </div>
                <button type="button" aria-label="关闭" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-mist" onClick={() => setSelectedId(null)}>
                  <X size={15} />
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between">
                <StationPill status={selected.status} />
                <span className="flex items-center gap-1 text-[12px] text-ink-2">
                  <Clock size={13} strokeWidth={1.75} /> {selected.hours}
                </span>
              </div>
              <Btn size="md" to={`/station/${selected.id}`} className="mt-4">
                查看网点详情
              </Btn>
            </div>
          )}
        </div>
      ) : (
        <Scroll className="px-5 pb-4">
          <div className="mb-3 flex items-center justify-between">
            <span className="flex items-center gap-2 text-[13px] text-ink-3">
              {stations.length} 个网点 <DemoTag />
            </span>
            <div className="w-[168px]">
              <Segmented
                items={[
                  { id: 'distance', label: '按距离' },
                  { id: 'status', label: '按状态' },
                ]}
                value={sort}
                onChange={setSort}
              />
            </div>
          </div>
          <div className="space-y-3">
            {stations.map((s) => (
              <StationCard key={s.id} station={s} status={s.status} to={`/station/${s.id}`} />
            ))}
          </div>
        </Scroll>
      )}
      <LocationSheet />
    </Page>
  )
}

const OTHER_CITIES = CITIES.map((c) => c.city).filter((c) => c !== DEMO_CITY)

export function MapSearch() {
  const all = useMapStations()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [history, setHistory] = useState(['梧桐里', '澄江路', '回收柜'])
  const query = q.trim()
  const areas = [...new Set(STATIONS.map((s) => s.area))]
  const communities = [...new Set(STATIONS.map((s) => s.community))]

  const otherCity = OTHER_CITIES.find((c) => query.includes(c))
  const results = useMemo(() => {
    if (!query) return []
    const k = query.replace(DEMO_CITY, '').trim()
    if (!k) return all
    return all.filter((s) => [s.name, s.address, s.area, s.community, typeLabel(s.type)].some((f) => f.includes(k)))
  }, [query, all])

  const pick = (v: string) => {
    setQ(v)
    setHistory((h) => [v, ...h.filter((x) => x !== v)].slice(0, 5))
  }

  return (
    <Page>
      <div className="flex shrink-0 items-center gap-2 px-5 pt-2 pb-3">
        <label className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-full bg-card px-4 shadow-card">
          <Search size={18} strokeWidth={1.6} className="shrink-0 text-ink-3" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="城市、地址、小区、商圈"
            aria-label="搜索回收网点"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-ink-3"
          />
          {q && (
            <button type="button" aria-label="清空" onClick={() => setQ('')} className="grid h-6 w-6 place-items-center rounded-full bg-mist">
              <X size={13} />
            </button>
          )}
        </label>
        <button type="button" className="h-12 px-2 text-[14px] text-ink-2" onClick={() => nav(-1)}>
          取消
        </button>
      </div>

      <Scroll className="px-5 pb-6">
        {!query ? (
          <div className="space-y-7 pt-2">
            <section>
              <h2 className="text-[13px] text-ink-3">最近搜索</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {history.map((h) => (
                  <button key={h} type="button" onClick={() => pick(h)} className="h-9 rounded-full border border-line bg-card px-4 text-[13px]">
                    {h}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h2 className="text-[13px] text-ink-3">当前城市</h2>
              <div className="mt-3 flex items-center gap-2 text-[15px]">
                <MapPin size={17} strokeWidth={1.6} /> {DEMO_CITY} <DemoTag>演示城市</DemoTag>
              </div>
            </section>
            <section>
              <h2 className="text-[13px] text-ink-3">商圈</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {areas.map((a) => (
                  <button key={a} type="button" onClick={() => pick(a)} className="h-9 rounded-full bg-mist px-4 text-[13px]">
                    {a}
                  </button>
                ))}
              </div>
            </section>
            <section>
              <h2 className="text-[13px] text-ink-3">小区</h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {communities.map((a) => (
                  <button key={a} type="button" onClick={() => pick(a)} className="h-9 rounded-full bg-mist px-4 text-[13px]">
                    {a}
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : otherCity ? (
          <Empty icon={<MapPinOff size={26} strokeWidth={1.5} />} title={`${otherCity}暂无演示数据`} hint={`原型只提供${DEMO_CITY}的模拟网点。真实产品上线后会按城市开放。`} action={<Btn size="sm" variant="secondary" onClick={() => setQ(DEMO_CITY)}>查看{DEMO_CITY}网点</Btn>} />
        ) : results.length === 0 ? (
          <Empty icon={<Search size={26} strokeWidth={1.5} />} title="没有找到相关网点" hint="试试小区名、路名，或「驿站」「回收柜」这样的类型。" />
        ) : (
          <>
            <div className="mb-3 flex items-center gap-2 text-[13px] text-ink-3">
              找到 {results.length} 个网点 <DemoTag />
            </div>
            <div className="space-y-3">
              {results.map((s) => (
                <StationCard key={s.id} station={s} status={s.status} to={`/station/${s.id}`} />
              ))}
            </div>
          </>
        )}
      </Scroll>
    </Page>
  )
}

export function StationDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const station = stationById(id)
  const all = useMapStations()
  const fav = useStore((s) => (id ? s.favorites.includes(id) : false))
  const toggle = useStore((s) => s.toggleFavorite)
  const used = useStore((s) => (id ? (s.stationState[id]?.used ?? 0) : 0))
  const packages = useStore((s) => s.packages)
  const pending = packages.filter((p) => p.status === 'pending')
  const setPreferred = useFlow((s) => s.setPreferred)
  const dist = useDistance()

  if (!station) return <Page><TopBar title="网点详情" /><Empty icon={<MapPinOff size={26} />} title="网点不存在" /></Page>

  const me = all.find((s) => s.id === station.id)!
  const d = dist(station)
  const usable = me.status === 'available' || me.status === 'limited'

  const startReturn = () => {
    setPreferred(station.id)
    if (pending.length === 1) nav(`/scan/${pending[0].id}/info`)
    else nav('/scan')
  }

  const heart = (
    <IconBtn label={fav ? '取消收藏' : '收藏网点'} onClick={() => { toggle(station.id); toast(fav ? '已取消收藏' : '已收藏，可在「收藏的网点」中查看') }}>
      <Heart size={19} strokeWidth={1.6} className={cx(fav && 'fill-leaf text-leaf')} />
    </IconBtn>
  )

  return (
    <Page tone="card">
      <TopBar title="网点详情" right={heart} />

      <div className="relative min-h-[230px] flex-1 bg-mist">
        {/* 整幅 3D 街景，按网点类型换主体建筑；是示意图，不是这个网点的真实街道 */}
        <Street3D name={STATION_ART[station.type]} className={cx('absolute inset-0 [@media(max-height:700px)]:object-[center_22%]', me.status === 'closed' && 'grayscale')} />
        <DemoTag className="absolute bottom-9 left-3 bg-card/90">演示街景 · 非真实街道</DemoTag>

        {/* 浮在街景上的一张卡：走过去要多久，右边是导航 */}
        <div className="absolute inset-x-4 top-3 flex items-center gap-3 rounded-[24px] bg-card py-3 pr-3 pl-5 shadow-float">
          <div className="min-w-0 flex-1">
            <div className="text-[12px] leading-4 font-medium text-ink-3">{d != null ? '步行前往' : '距离'}</div>
            {d != null ? (
              <div className="mt-0.5 flex items-baseline gap-2 whitespace-nowrap">
                <span className="num text-[26px] leading-8 text-leaf-ink">{walkMin(d)} 分钟</span>
                <span className="tnum text-[13px] text-ink-2">{distance(d)}</span>
              </div>
            ) : (
              <div className="mt-0.5 text-[17px] leading-8">未授权位置</div>
            )}
          </div>
          <button
            type="button"
            aria-label="导航前往"
            onClick={() => toast('原型不调用真实导航。请按街景上的路线示意前往。')}
            className="motion-control grid h-12 w-12 shrink-0 place-items-center rounded-full bg-leaf text-white transition-transform duration-200 ease-out active:scale-95"
          >
            <Navigation size={19} strokeWidth={1.75} />
          </button>
        </div>
      </div>

      <div className="relative z-10 -mt-6 flex min-h-0 flex-col rounded-t-[28px] bg-card shadow-float">
        <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-line" />
        <Scroll className="px-5 pt-4 pb-2">
          <div className="flex items-start gap-3">
            {/* 名称在「·」处换行，不把一个词拆成两行 */}
            <h1 className="min-w-0 flex-1 text-[22px] leading-[1.3] font-normal tracking-[-0.02em]">
              {station.name.split(' · ').map((part, i, all) => (
                <span key={i} className="inline-block">
                  {part}
                  {i < all.length - 1 && '\u00a0·\u00a0'}
                </span>
              ))}
            </h1>
            <span className="mt-0.5 shrink-0">
              <StationPill status={me.status} />
            </span>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <DemoTag>演示网点</DemoTag>
            <p className="min-w-0 truncate text-[13px] leading-5 text-ink-2">{station.closedReason && me.status === 'closed' ? station.closedReason : STATUS_META[me.status].hint}</p>
          </div>

          <Capacity used={used} capacity={station.capacity} status={me.status} art={STATION_ART[station.type]} />

          <dl className="mt-4 text-[14px] leading-5">
            {[
              ['营业时间', station.hours],
              ['确认方式', station.confirm === 'self' ? '自助扫码' : '扫码或工作人员确认'],
              ['地址', `${station.address} · ${station.community}`],
            ].map(([k, v]) => (
              <div key={k} className="flex items-start justify-between gap-6 py-2.5">
                <dt className="shrink-0 text-ink-3">{k}</dt>
                <dd className="min-w-0 text-right font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        </Scroll>

        <div className="shrink-0 px-5 pt-2 pb-5">
          {/* 网点能收袋就能滑：只有一件待归还时直接进它的归还流程，否则先去扫码识别 */}
          <SlideBtn disabled={!usable} onDone={startReturn}>
            {!usable ? STATUS_META[me.status].zh + '，暂不可归还' : '滑动归还'}
          </SlideBtn>
        </div>
      </div>
    </Page>
  )
}

/**
 * 回收容量：不套底色框（用户点名取消了原来的浅蓝底），左边环形图显示已用比例和还剩多少个空位，右边是这个网点的大号 3D 建筑，伸到屏幕右边缘。
 * 颜色跟网点状态走，数字和文字承担含义。暂时关闭的网点不显示容量，只留一句说明和灰掉的建筑。
 */
function Capacity({ used, capacity, status, art }: { used: number; capacity: number; status: 'available' | 'limited' | 'full' | 'closed'; art: Art3DName }) {
  const closed = status === 'closed'
  const ratio = capacity > 0 ? Math.min(1, used / capacity) : 0
  const left = Math.max(0, capacity - used)
  const R = 31
  const C = 2 * Math.PI * R
  const stroke = status === 'full' ? 'stroke-clay' : status === 'limited' ? 'stroke-amber' : 'stroke-leaf'
  return (
    // 外层一直延伸到屏幕右边缘，建筑图贴着这条边，只露出左边一大半
    <div className="relative mt-7 -mr-5 pr-5">
      <div className="flex min-h-[108px] items-center gap-4 py-2 pr-[112px]">
        {closed ? (
          <div className="min-w-0">
            <div className="text-[12px] leading-4 font-medium text-ink-3">回收容量</div>
            <div className="mt-1 text-[15px] leading-5">暂停服务，不接收包装</div>
          </div>
        ) : (
          <>
            <div className="relative h-[76px] w-[76px] shrink-0" role="img" aria-label={`回收容量已用 ${Math.round(ratio * 100)}%`}>
              <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90" aria-hidden>
                <circle cx="38" cy="38" r={R} fill="none" strokeWidth="8" className="stroke-mist" />
                {ratio > 0 && <circle cx="38" cy="38" r={R} fill="none" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${ratio * C} ${C}`} className={stroke} />}
              </svg>
              <div className="absolute inset-0 grid place-content-center text-center">
                <div className="tnum text-[17px] leading-5 font-medium">{Math.round(ratio * 100)}%</div>
                <div className="text-[10px] leading-3 text-ink-3">已用</div>
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[12px] leading-4 font-medium text-ink-3">回收容量</div>
              <div className="mt-1 flex items-baseline gap-1.5 whitespace-nowrap">
                <span className="num text-[32px] leading-9">{left}</span>
                <span className="text-[13px] text-ink-2">个空位</span>
              </div>
              <div className="tnum mt-0.5 text-[12px] whitespace-nowrap text-ink-3">
                已用 {used} · 共 {capacity}
              </div>
            </div>
          </>
        )}
      </div>
      <span
        aria-hidden
        style={{ backgroundImage: `url(${assetUrl(`3d/${art}.webp`)})`, backgroundSize: '150px 150px' }}
        className={cx('pointer-events-none absolute right-0 -bottom-3 h-[150px] w-[134px] bg-left bg-no-repeat', closed && 'opacity-70 grayscale')}
      />
    </div>
  )
}

export function Favorites() {
  const favorites = useStore((s) => s.favorites)
  const all = useMapStations()
  const list = all.filter((s) => favorites.includes(s.id))
  return (
    <Page>
      <TopBar title="收藏的网点" />
      <Scroll className="px-5 pb-6">
        {list.length === 0 ? (
          <Empty icon={<Heart size={26} strokeWidth={1.5} />} title="还没有收藏的网点" hint="在网点详情页点右上角的心形，就能把常用网点收在这里。" action={<Btn size="sm" to="/map">去看看附近网点</Btn>} />
        ) : (
          <div className="space-y-3">
            {list.map((s) => (
              <StationCard key={s.id} station={s} status={s.status} to={`/station/${s.id}`} />
            ))}
          </div>
        )}
      </Scroll>
    </Page>
  )
}
