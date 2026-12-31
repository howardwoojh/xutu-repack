// 续途 B 端外壳：顶部固定栏（标题 + 角色切换）、内容区、底部 4 个一级 Tab。
// 路由 /biz/:role/:tab。切换角色后内容和底部导航一起换，并回到该角色的默认 Tab。
// 身份跟着当前角色走：在这里切到另一端，下次打开 App 也落在那一端。
import { useEffect, type ComponentType } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeftRight, Boxes, ChartColumn, ClipboardList, LayoutDashboard, Route, ScanLine, UserRound, Warehouse } from 'lucide-react'
import { LogoMark } from '../components/art'
import { cx } from '../components/ui'
import { useIdentity } from '../store/useIdentity'
import { CourierData, CourierScan, CourierStations, CourierTasks } from './biz/Courier'
import { Seg } from './biz/kit'
import { MerchantAssets, MerchantMe, MerchantOrders, MerchantOverview } from './biz/Merchant'

type Role = 'merchant' | 'courier'
type Go = (tab: string) => void
interface Tab {
  id: string
  label: string
  icon: typeof Route
  view: ComponentType<{ go: Go }>
}

const ROLES: { id: Role; label: string }[] = [
  { id: 'merchant', label: '商家端' },
  { id: 'courier', label: '快递公司端' },
]

const TABS: Record<Role, Tab[]> = {
  merchant: [
    { id: 'overview', label: '总览', icon: LayoutDashboard, view: MerchantOverview },
    { id: 'orders', label: '订单', icon: ClipboardList, view: MerchantOrders },
    { id: 'assets', label: '资产', icon: Boxes, view: MerchantAssets },
    { id: 'me', label: '我的', icon: UserRound, view: MerchantMe },
  ],
  courier: [
    { id: 'tasks', label: '任务', icon: Route, view: CourierTasks },
    { id: 'scan', label: '扫码', icon: ScanLine, view: CourierScan },
    { id: 'stations', label: '网点', icon: Warehouse, view: CourierStations },
    { id: 'data', label: '数据', icon: ChartColumn, view: CourierData },
  ],
}

export function Biz() {
  const params = useParams()
  const nav = useNavigate()
  const identity = useIdentity((s) => s.identity)
  const choose = useIdentity((s) => s.choose)
  // 地址里没写角色时，按当前身份决定进哪一端
  const role: Role = params.role === 'courier' || params.role === 'merchant' ? params.role : identity === 'courier' ? 'courier' : 'merchant'
  const tabs = TABS[role]
  const tab = tabs.find((t) => t.id === params.tab) ?? tabs[0]

  useEffect(() => {
    if (identity !== role) choose(role)
  }, [identity, role, choose])

  // 地址不完整或写错时，落到该角色的默认 Tab
  if (params.role !== role || params.tab !== tab.id) return <Navigate to={`/biz/${role}/${tab.id}`} replace />

  const go: Go = (id) => nav(`/biz/${role}/${id}`, { replace: true })
  const View = tab.view

  return (
    <div className="flex h-full flex-col bg-xt-bg text-ink">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-xt-line bg-white px-3">
        <button type="button" aria-label="切换身份" onClick={() => nav('/identity')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-ink-2 active:bg-xt-bg">
          <ArrowLeftRight size={19} strokeWidth={1.75} />
        </button>
        <h1 className="flex min-w-0 flex-1 items-center gap-1.5">
          <LogoMark size={22} />
          <span className="text-[17px] font-semibold tracking-tight">续途</span>
          <span className="text-[11px] font-medium tracking-[0.14em] text-ink-2">XUTU</span>
        </h1>
        <Seg label="角色" size="sm" className="shrink-0" items={ROLES} value={role} onChange={(r) => nav(`/biz/${r}/${TABS[r][0].id}`, { replace: true })} />
      </header>

      <main key={`${role}/${tab.id}`} className="no-scrollbar min-h-0 flex-1 overflow-y-auto">
        <View go={go} />
      </main>

      <nav aria-label={`${ROLES.find((r) => r.id === role)!.label}导航`} style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }} className="flex shrink-0 border-t border-xt-line bg-white px-2 pt-1.5">
        {tabs.map((t) => {
          const on = t.id === tab.id
          return (
            <button
              key={t.id}
              type="button"
              aria-current={on ? 'page' : undefined}
              onClick={() => go(t.id)}
              className={cx('flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] transition-colors', on ? 'font-semibold text-xt' : 'text-ink-2')}
            >
              <t.icon size={22} strokeWidth={on ? 2 : 1.6} />
              {t.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
