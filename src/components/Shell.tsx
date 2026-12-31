import { useEffect, useRef, type RefObject } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Gift, House, MapPin, ScanLine, UserRound } from 'lucide-react'
import { LogoMark } from './art'
import { cx, Toaster } from './ui'

const TABS = [
  { to: '/', label: '首页', icon: House, end: true },
  { to: '/map', label: '网点', icon: MapPin },
  { to: '/scan', label: '扫码归还', icon: ScanLine, primary: true },
  { to: '/rewards', label: '兑换', icon: Gift },
  { to: '/profile', label: '我的', icon: UserRound },
]
const TAB_ROUTES = ['/', '/map', '/rewards', '/profile']

/**
 * 手机外框顶部的状态栏。正中间的续途标志是用户点名要的：在任何一页点它，直接回到主页面
 * （身份选择页 `/identity`；用户说的“主页面”一直指这一页，各身份自己的首页叫“主页”）。
 * 电脑上的手机外框显示完整状态栏；真手机显示一条只保留标志的精简栏，避免重复伪造系统时间和电量。
 */
function StatusBar({ dark }: { dark: boolean }) {
  return (
    <div className={cx('shrink-0', dark ? 'bg-ink text-white' : 'bg-paper text-ink')} style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="relative flex h-11 items-center justify-center text-[15px] font-medium sm:justify-between sm:px-8">
        <span className="hidden sm:inline" aria-hidden>9:41</span>
        <Link
          to="/identity"
          aria-label="回到主页面"
          title="回到主页面"
          className={cx(
            'absolute top-1/2 left-1/2 grid h-9 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full transition active:scale-95',
            dark ? 'hover:bg-white/10' : 'hover:bg-mist',
          )}
        >
          <LogoMark size={22} tone={dark ? 'light' : 'dark'} />
        </Link>
        <span className="hidden items-center gap-1.5 sm:flex" aria-hidden>
          <svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5" width="3" height="7" rx="1" /><rect x="10" y="2.5" width="3" height="9.5" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" /></svg>
          <svg width="26" height="12" viewBox="0 0 26 12" fill="none" stroke="currentColor"><rect x="0.5" y="0.5" width="22" height="11" rx="3.5" opacity="0.5" /><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor" stroke="none" /><path d="M24.5 4v4" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" /></svg>
        </span>
      </div>
    </div>
  )
}

function TabBar() {
  return (
    <nav className="shrink-0 bg-paper px-4 pt-1" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }} aria-label="主导航">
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

/**
 * 往右滑返回上一页（用户点名要的）。手指和鼠标拖动都算。
 * 页面上有返回箭头时等同于点它（各页自己的返回逻辑不变）；没有箭头的页面回到上一个浏览的页面。
 * 不触发的情况：弹层打开时；从地图、滑动归还这类自己要横向拖动的地方起手（标了 data-no-swipe）；
 * 从输入框起手；从已经横向滚动过的卡片排起手（那时往右滑是把它滚回去）。
 */
function useSwipeBack(ref: RefObject<HTMLDivElement | null>) {
  const nav = useNavigate()
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let start: { x: number; y: number; t: number } | null = null

    const allowed = (target: EventTarget | null) => {
      if (!(target instanceof Element) || !el.contains(target)) return false
      if (target.closest('[data-no-swipe], input, textarea, select, #overlay')) return false
      for (let n: Element | null = target; n && n !== el; n = n.parentElement) {
        if (n.scrollLeft > 0 && n.scrollWidth > n.clientWidth + 4) return false
      }
      return true
    }
    const begin = (x: number, y: number, target: EventTarget | null) => {
      start = allowed(target) ? { x, y, t: performance.now() } : null
    }
    const goBack = () => {
      const overlay = document.getElementById('overlay')
      if (overlay && overlay.childElementCount > 0) return false
      const back = el.querySelector<HTMLElement>('button[aria-label="返回"], a[aria-label="返回"]')
      if (back) back.click()
      else if (((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0) nav(-1)
      else return false
      return true
    }
    /** 够长、够横、够快才算一次返回手势 */
    const finish = (x: number, y: number) => {
      const s = start
      start = null
      if (!s) return false
      const dx = x - s.x
      const dy = Math.abs(y - s.y)
      if (dx < 72 || dy > dx * 0.6 || performance.now() - s.t > 900) return false
      return goBack()
    }

    const touchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) { start = null; return }
      begin(e.touches[0].clientX, e.touches[0].clientY, e.target)
    }
    const touchEnd = (e: TouchEvent) => {
      const t = e.changedTouches[0]
      if (t) finish(t.clientX, t.clientY)
    }
    const mouseDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button === 0) begin(e.clientX, e.clientY, e.target)
    }
    const mouseUp = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const dragged = !!start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10
      const went = finish(e.clientX, e.clientY)
      if (!went && !dragged) return
      // 鼠标拖完松开时，如果起点和终点落在同一个按钮或卡片上，浏览器还会补一次点击：吞掉它，
      // 免得刚返回又点进去；拖得不够长没返回的，也不该算成点了一下卡片
      const swallow = (c: Event) => { c.stopPropagation(); c.preventDefault() }
      window.addEventListener('click', swallow, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener('click', swallow, true), 60)
    }

    // 电脑上用鼠标在卡片（链接、图片）上横拖，浏览器会当成“拖走这个链接”，手势就断了：手势进行中不让它拖
    const noDrag = (e: DragEvent) => { if (start) e.preventDefault() }
    const cancel = () => { start = null }

    el.addEventListener('touchstart', touchStart, { passive: true })
    el.addEventListener('touchend', touchEnd, { passive: true })
    el.addEventListener('touchcancel', cancel, { passive: true })
    el.addEventListener('pointerdown', mouseDown)
    el.addEventListener('dragstart', noDrag)
    window.addEventListener('pointerup', mouseUp)
    return () => {
      el.removeEventListener('touchstart', touchStart)
      el.removeEventListener('touchend', touchEnd)
      el.removeEventListener('touchcancel', cancel)
      el.removeEventListener('pointerdown', mouseDown)
      el.removeEventListener('dragstart', noDrag)
      window.removeEventListener('pointerup', mouseUp)
    }
  }, [nav, ref])
}

/** Phone frame on desktop, edge-to-edge on a real phone. */
export function Shell() {
  const { pathname } = useLocation()
  const phone = useRef<HTMLDivElement>(null)
  useSwipeBack(phone)
  const showTabs = TAB_ROUTES.includes(pathname)
  const darkTop = pathname === '/scan' || /^\/scan\/[^/]+\/confirm/.test(pathname)
  return (
    <div className="flex h-full justify-center sm:items-center sm:py-6">
      <div
        id="phone"
        ref={phone}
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
