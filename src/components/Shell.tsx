import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Gift, House, MapPin, ScanLine, UserRound } from 'lucide-react'
import { cx, Toaster } from './ui'

const TABS = [
  { to: '/', label: '首页', icon: House, end: true },
  { to: '/map', label: '网点', icon: MapPin },
  { to: '/scan', label: '扫码归还', icon: ScanLine, primary: true },
  { to: '/rewards', label: '兑换', icon: Gift },
  { to: '/profile', label: '我的', icon: UserRound },
]
const TAB_ROUTES = ['/', '/map', '/rewards', '/profile']

function StatusBar({ dark }: { dark: boolean }) {
  return (
    <div className={cx('hidden h-11 shrink-0 items-center justify-between px-8 text-[15px] font-medium sm:flex', dark ? 'bg-ink text-white' : 'bg-paper text-ink')} aria-hidden>
      <span>9:41</span>
      <span className="flex items-center gap-1.5">
        <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5" width="3" height="7" rx="1" /><rect x="10" y="2.5" width="3" height="9.5" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
        <svg width="26" height="12" viewBox="0 0 26 12" fill="none" stroke="currentColor"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" opacity="0.5" /><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor" stroke="none" /><path d="M24.5 4v4" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" /></svg>
      </span>
    </div>
  )
}

function TabBar() {
  return (
    <nav className="shrink-0 bg-paper px-4 pt-1 pb-4" aria-label="主导航">
      <div className="flex h-[68px] items-center rounded-full bg-ink px-2 shadow-float">
        {TABS.map((t) =>
          t.primary ? (
            <NavLink key={t.to} to={t.to} aria-label={t.label} className="relative -translate-y-1 mx-1 grid h-16 w-16 shrink-0 place-items-center rounded-full bg-leaf text-white ring-4 ring-paper shadow-float transition active:scale-95">
              <t.icon size={24} strokeWidth={1.75} />
            </NavLink>
          ) : (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) => cx('flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-full text-[11px] transition', isActive ? 'text-white' : 'text-white/50')}
            >
              {({ isActive }) => (
                <>
                  <t.icon size={22} strokeWidth={isActive ? 2 : 1.6} />
                  <span className={cx(isActive && 'font-medium')}>{t.label}</span>
                </>
              )}
            </NavLink>
          ),
        )}
      </div>
    </nav>
  )
}

/** Phone frame on desktop, edge-to-edge on a real phone. */
export function Shell() {
  const { pathname } = useLocation()
  const showTabs = TAB_ROUTES.includes(pathname)
  const darkTop = pathname === '/scan' || /^\/scan\/[^/]+\/confirm/.test(pathname)
  return (
    <div className="flex h-full justify-center sm:items-center sm:py-6">
      <div
        id="phone"
        className="relative flex h-full w-full max-w-[430px] flex-col overflow-hidden bg-paper sm:h-[min(880px,100%)] sm:w-[402px] sm:rounded-[48px] sm:border-[6px] sm:border-ink sm:shadow-float"
      >
        <StatusBar dark={darkTop} />
        <div className="relative min-h-0 flex-1">
          <Outlet />
        </div>
        {showTabs && <TabBar />}
        <div id="overlay" className="pointer-events-none absolute inset-0 z-40" />
        <Toaster />
      </div>
    </div>
  )
}
