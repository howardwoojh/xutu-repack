import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Check, ChevronRight, ChevronsRight, CircleAlert, CircleCheck, CircleSlash, CircleX } from 'lucide-react'
import { create } from 'zustand'
import { STATUS_META, type StationStatus } from '../data/stations'
import { statusMeta, type PkgStatus } from '../store/types'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

/* ---------- layout ---------- */

export function Page({ children, className, tone = 'paper' }: { children: ReactNode; className?: string; tone?: 'paper' | 'forest' | 'card' | 'ink' }) {
  const bg = tone === 'forest' ? 'bg-forest text-on-forest' : tone === 'ink' ? 'bg-ink text-white' : tone === 'card' ? 'bg-card' : 'bg-paper'
  return <div className={cx('flex h-full flex-col', bg, className)}>{children}</div>
}

export function Scroll({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('no-scrollbar min-h-0 flex-1 overflow-y-auto', className)}>{children}</div>
}

export function Footer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('shrink-0 px-5 pt-3', className)} style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom))' }}>{children}</div>
}

export function IconBtn({
  children,
  onClick,
  label,
  tone = 'light',
  to,
  className,
}: {
  children: ReactNode
  onClick?: () => void
  label: string
  tone?: 'light' | 'dark' | 'forest' | 'glass'
  to?: string
  className?: string
}) {
  const cls = cx(
    'motion-control relative grid h-11 w-11 shrink-0 place-items-center rounded-full transition-[transform,background-color,border-color,color,opacity] duration-200 ease-out active:scale-95',
    tone === 'light' && 'border border-line bg-card text-ink hover:bg-mist',
    tone === 'dark' && 'bg-forest-2 text-on-forest hover:bg-forest-3',
    tone === 'forest' && 'bg-leaf text-white hover:opacity-90',
    tone === 'glass' && 'bg-white/12 text-white backdrop-blur hover:bg-white/18',
    className,
  )
  if (to)
    return (
      <Link to={to} aria-label={label} className={cls}>
        {children}
      </Link>
    )
  return (
    <button type="button" aria-label={label} onClick={onClick} className={cls}>
      {children}
    </button>
  )
}

export function TopBar({
  title,
  back = true,
  backTo,
  right,
  tone = 'light',
}: {
  title?: string
  back?: boolean
  backTo?: string
  right?: ReactNode
  tone?: 'light' | 'dark' | 'glass'
}) {
  const nav = useNavigate()
  return (
    <header className="flex shrink-0 items-center gap-3 px-5 pt-2 pb-3">
      {back ? (
        <IconBtn label="返回" tone={tone === 'light' ? 'light' : tone === 'dark' ? 'dark' : 'glass'} onClick={() => (backTo ? nav(backTo) : nav(-1))}>
          <ArrowLeft size={20} strokeWidth={1.75} />
        </IconBtn>
      ) : (
        <span className="w-11" />
      )}
      <h1 className={cx('min-w-0 flex-1 truncate text-center text-[17px] font-medium', tone !== 'light' && 'text-white')}>{title}</h1>
      <div className="flex w-11 justify-end">{right}</div>
    </header>
  )
}

/* ---------- surfaces ---------- */

export function Card({ children, className, to, onClick, tone = 'card' }: { children: ReactNode; className?: string; to?: string; onClick?: () => void; tone?: 'card' | 'forest' | 'mist' }) {
  const cls = cx(
    'motion-control block rounded-card text-left',
    tone === 'card' && 'bg-card shadow-card',
    tone === 'forest' && 'bg-forest text-on-forest',
    tone === 'mist' && 'bg-mist',
    (to || onClick) && 'transition-[transform,box-shadow] duration-200 ease-out active:scale-[0.99]',
    className,
  )
  if (to)
    return (
      <Link to={to} className={cls}>
        {children}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cx(cls, 'w-full')}>
        {children}
      </button>
    )
  return <div className={cls}>{children}</div>
}

export function SectionHead({ title, action, to, className }: { title: string; action?: string; to?: string; className?: string }) {
  return (
    <div className={cx('flex items-baseline justify-between px-1', className)}>
      <h2 className="text-[17px] font-medium">{title}</h2>
      {action && to && (
        <Link to={to} className="text-[13px] text-ink-2">
          {action}
        </Link>
      )}
    </div>
  )
}

/**
 * 滑动确认条：把左边的滑块拖到最右边才触发。只点一下、或用键盘按回车 / 空格时，滑块自己滑过去再触发，
 * 所以不会拖动的人（键盘、读屏、鼠标演示）也能用。禁用时滑块不动，文字写明原因。
 */
export function SlideBtn({ children, onDone, disabled }: { children: ReactNode; onDone: () => void; disabled?: boolean }) {
  const KNOB = 64
  const PAD = 4
  const track = useRef<HTMLButtonElement>(null)
  const drag = useRef<{ from: number; moved: boolean } | null>(null)
  const [x, setX] = useState(0)
  const [phase, setPhase] = useState<'idle' | 'drag' | 'done'>('idle')
  const max = () => (track.current ? track.current.clientWidth - KNOB - PAD * 2 : 0)

  const finish = () => {
    setPhase('done')
    setX(max())
    window.setTimeout(() => {
      onDone()
      setPhase('idle')
      setX(0)
    }, 240)
  }
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (disabled || phase === 'done') return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { from: e.clientX - x, moved: false }
    setPhase('drag')
  }
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d) return
    const nx = Math.min(max(), Math.max(0, e.clientX - d.from))
    if (Math.abs(nx - x) > 3) d.moved = true
    setX(nx)
  }
  const up = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    if (!d.moved || x >= max() * 0.8) finish()
    else {
      setPhase('idle')
      setX(0)
    }
  }
  const progress = max() > 0 ? x / max() : 0

  return (
    <button
      ref={track}
      type="button"
      disabled={disabled}
      data-no-swipe
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      // 指针操作已在上面处理；这里只接键盘触发的点击（detail 为 0）
      onClick={(e) => e.detail === 0 && phase === 'idle' && finish()}
      className={cx('relative block h-14 w-full touch-none rounded-full bg-mist text-[15px] font-medium select-none', disabled ? 'text-ink-3' : 'text-ink')}
    >
      {/* 滑块滑过的地方留下一段蓝色，看得出滑到哪了 */}
      {!disabled && x > 0 && <span aria-hidden style={{ width: x + KNOB + PAD }} className={cx('absolute top-0 bottom-0 left-0 rounded-full bg-leaf/20', phase !== 'drag' && 'transition-[width] duration-200 ease-out')} />}
      <span
        aria-hidden
        style={{ transform: `translateX(${x}px)` }}
        className={cx(
          'absolute top-1 left-1 z-[1] grid h-12 w-16 place-items-center rounded-full',
          disabled ? 'bg-line text-ink-3' : 'bg-leaf text-white',
          phase !== 'drag' && 'transition-transform duration-200 ease-out',
        )}
      >
        <ChevronsRight size={22} strokeWidth={2} className={cx(!disabled && phase === 'idle' && 'animate-nudge')} />
      </span>
      <span style={{ opacity: 1 - progress }} className="relative block truncate pr-4 pl-[76px] text-center">
        {children}
      </span>
    </button>
  )
}

export function Field({ label, children, tone = 'light', className }: { label: string; children: ReactNode; tone?: 'light' | 'dark'; className?: string }) {
  return (
    <div className={className}>
      <div className={cx('text-[12px] leading-4 font-medium', tone === 'dark' ? 'text-on-forest-2' : 'text-ink-3')}>{label}</div>
      <div className={cx('mt-1 text-[15px] leading-5', tone === 'dark' ? 'text-on-forest' : 'text-ink')}>{children}</div>
    </div>
  )
}

export function Thumb({ children, tone = 'mist', size = 48 }: { children: ReactNode; tone?: 'mist' | 'leaf' | 'forest' | 'card' | 'amber' | 'clay'; size?: number }) {
  return (
    <span
      style={{ width: size, height: size }}
      className={cx(
        'grid shrink-0 place-items-center rounded-full',
        tone === 'mist' && 'bg-mist text-ink',
        tone === 'leaf' && 'bg-leaf-soft text-forest',
        tone === 'forest' && 'bg-forest text-on-forest',
        tone === 'card' && 'border border-line bg-card text-ink',
        tone === 'amber' && 'bg-amber-soft text-amber-ink',
        tone === 'clay' && 'bg-clay-soft text-clay-ink',
      )}
    >
      {children}
    </span>
  )
}

export function Row({
  thumb,
  title,
  sub,
  right,
  to,
  onClick,
  chevron,
  className,
}: {
  thumb?: ReactNode
  title: ReactNode
  sub?: ReactNode
  right?: ReactNode
  to?: string
  onClick?: () => void
  chevron?: boolean
  className?: string
}) {
  const inner = (
    <>
      {thumb}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px]">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-[13px] text-ink-3">{sub}</span>}
      </span>
      {right}
      {chevron && <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />}
    </>
  )
  const cls = cx('flex w-full items-center gap-3 py-3 text-left', className)
  if (to)
    return (
      <Link to={to} className={cls}>
        {inner}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls}>
        {inner}
      </button>
    )
  return <div className={cls}>{inner}</div>
}

/* ---------- controls ---------- */

export function Btn({
  children,
  onClick,
  to,
  variant = 'primary',
  size = 'lg',
  disabled,
  className,
  replace,
}: {
  children: ReactNode
  onClick?: () => void
  to?: string
  variant?: 'primary' | 'secondary' | 'onDark' | 'ghost' | 'danger'
  size?: 'lg' | 'md' | 'sm'
  disabled?: boolean
  className?: string
  replace?: boolean
}) {
  const cls = cx(
    'motion-control inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-[transform,background-color,border-color,color,box-shadow,opacity] duration-200 ease-out active:scale-[0.98]',
    size === 'lg' && 'h-14 w-full text-[16px]',
    size === 'md' && 'h-11 w-full text-[14px]',
    size === 'sm' && 'h-9 shrink-0 px-4 text-[13px]',
    variant === 'primary' && 'bg-leaf text-white hover:opacity-90',
    variant === 'secondary' && 'border border-line bg-card text-ink hover:bg-mist',
    variant === 'onDark' && 'bg-on-forest text-forest hover:bg-card',
    variant === 'ghost' && 'text-ink-2 hover:bg-mist',
    variant === 'danger' && 'border border-clay/40 bg-card text-clay hover:bg-clay-soft',
    disabled && 'pointer-events-none opacity-40',
    className,
  )
  if (to && !disabled)
    return (
      <Link to={to} replace={replace} className={cls}>
        {children}
      </Link>
    )
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={cls}>
      {children}
    </button>
  )
}

export function Chips<T extends string>({ items, value, onChange, className }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cx('no-scrollbar flex gap-2 overflow-x-auto', className)} role="group">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={value === it.id}
          onClick={() => onChange(it.id)}
          className={cx(
            'h-9 shrink-0 rounded-full px-4 text-[13px] whitespace-nowrap transition',
            value === it.id ? 'bg-leaf text-white' : 'border border-line bg-card text-ink-2',
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function Segmented<T extends string>({ items, value, onChange }: { items: { id: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-full bg-mist p-1" role="group">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={value === it.id}
          onClick={() => onChange(it.id)}
          className={cx('h-9 flex-1 rounded-full text-[13px] transition', value === it.id ? 'bg-card font-medium text-ink shadow-card' : 'text-ink-2')}
        >
          {it.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-leaf' : 'bg-line')}
    >
      <span className={cx('absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
    </button>
  )
}

/* ---------- tags ---------- */

export function Pill({ children, tone = 'neutral', className }: { children: ReactNode; tone?: 'neutral' | 'leaf' | 'amber' | 'clay' | 'gray' | 'dark' | 'forest' | 'outline'; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-3 text-[12px] whitespace-nowrap',
        tone === 'neutral' && 'border border-line bg-paper text-ink',
        tone === 'outline' && 'border border-line text-ink-2',
        tone === 'leaf' && 'bg-leaf-soft text-forest',
        tone === 'amber' && 'bg-amber-soft text-amber-ink',
        tone === 'clay' && 'bg-clay-soft text-clay-ink',
        tone === 'gray' && 'bg-mist text-ink-2',
        tone === 'dark' && 'bg-forest-2 text-on-forest',
        tone === 'forest' && 'bg-leaf text-white',
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Every simulated number or surface carries this tag. */
export function DemoTag({ children = 'DEMO DATA', tone = 'light', className }: { children?: ReactNode; tone?: 'light' | 'dark'; className?: string }) {
  return (
    <span
      className={cx(
        'inline-flex h-5 items-center rounded-full px-2 text-[10px] font-medium tracking-wider whitespace-nowrap',
        tone === 'light' ? 'border border-line text-ink-3' : 'border border-forest-3 text-on-forest-2',
        className,
      )}
    >
      {children}
    </span>
  )
}

const STATION_TONE: Record<StationStatus, 'leaf' | 'amber' | 'clay' | 'gray'> = { available: 'leaf', limited: 'amber', full: 'clay', closed: 'gray' }
const STATION_ICON = { available: CircleCheck, limited: CircleAlert, full: CircleX, closed: CircleSlash }

/**
 * 网点状态标签：图标加英文名（Available / Limited / Full / Closed），不写中文。
 * 用户定的：先要过「正常回收只放一个蓝色小点」，看过之后改成「留下英文提示字就可以了」。
 * 中文状态名放在 title 里；short 只给演示控制台用，显示中文。
 */
export function StationPill({ status, short }: { status: StationStatus; short?: boolean }) {
  const Icon = STATION_ICON[status]
  const m = STATUS_META[status]
  return (
    <span title={m.zh} className="inline-flex shrink-0">
      <Pill tone={STATION_TONE[status]}>
        <Icon size={13} strokeWidth={2} />
        {short ? m.zh : m.en}
      </Pill>
    </span>
  )
}

const PKG_TONE: Record<PkgStatus, 'neutral' | 'leaf' | 'amber' | 'gray'> = {
  shipped: 'neutral',
  delivered: 'neutral',
  pending: 'amber',
  returning: 'neutral',
  returned: 'leaf',
  cleaning: 'gray',
  ready: 'gray',
}
export function PkgPill({ status }: { status: PkgStatus }) {
  return <Pill tone={PKG_TONE[status]}>{statusMeta(status).zh}</Pill>
}

/* ---------- dotted progress (the reference's signature component) ---------- */

export function Steps({ total, current, tone = 'light', labels }: { total: number; current: number; tone?: 'light' | 'dark'; labels?: string[] }) {
  const dark = tone === 'dark'
  return (
    <div>
      <div className="flex items-center">
        {Array.from({ length: total }, (_, i) => {
          const done = i < current
          const active = i === current
          return (
            <div key={i} className={cx('flex items-center', i < total - 1 && 'flex-1')}>
              <span
                className={cx(
                  'grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-[1.5px]',
                  done && (dark ? 'border-sprout bg-sprout text-forest' : 'border-leaf bg-leaf text-white'),
                  active && (dark ? 'border-sprout text-sprout' : 'border-leaf text-leaf'),
                  !done && !active && (dark ? 'border-forest-3 text-forest-3' : 'border-line text-line'),
                )}
              >
                {done ? <Check size={12} strokeWidth={3} /> : <span className={cx('h-1.5 w-1.5 rounded-full', active ? 'bg-current' : 'bg-transparent')} />}
              </span>
              {i < total - 1 && (
                <span
                  className={cx('mx-1.5 h-0 flex-1 border-t-2 border-dotted', i < current ? (dark ? 'border-sprout' : 'border-leaf') : dark ? 'border-forest-3' : 'border-line')}
                />
              )}
            </div>
          )
        })}
      </div>
      {labels && (
        <div className="mt-2 flex justify-between">
          {labels.map((l, i) => (
            <span
              key={l}
              className={cx(
                'text-[11px]',
                i === 0 ? 'text-left' : i === labels.length - 1 ? 'text-right' : 'text-center',
                i <= current ? (dark ? 'text-on-forest' : 'text-ink') : dark ? 'text-on-forest-2' : 'text-ink-3',
              )}
            >
              {l}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

export function Meter({ value, max, tone = 'leaf', dark }: { value: number; max: number; tone?: 'leaf' | 'amber' | 'clay'; dark?: boolean }) {
  const pct = Math.max(0, Math.min(1, max ? value / max : 0)) * 100
  const track = dark ? 'bg-forest-3' : tone === 'leaf' ? 'bg-leaf-soft' : tone === 'amber' ? 'bg-amber-soft' : 'bg-clay-soft'
  const fill = dark ? 'bg-sprout' : tone === 'leaf' ? 'bg-leaf' : tone === 'amber' ? 'bg-amber' : 'bg-clay'
  return (
    <div className={cx('h-2 overflow-hidden rounded-full', track)} role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className={cx('h-full rounded-full transition-[width] duration-500', fill)} style={{ width: `${pct}%` }} />
    </div>
  )
}

/* ---------- overlays ---------- */

export function Sheet({ open, onClose, children, tone = 'light', dismissable = true }: { open: boolean; onClose?: () => void; children: ReactNode; tone?: 'light' | 'dark'; dismissable?: boolean }) {
  const host = typeof document !== 'undefined' ? document.getElementById('overlay') : null
  const panelRef = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!open || !host) return
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const phone = document.getElementById('phone')
    const background = phone ? [...phone.children].filter((element) => element !== host) as HTMLElement[] : []
    background.forEach((element) => { element.inert = true })

    const focusable = () => panelRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])') ?? []
    const frame = requestAnimationFrame(() => (focusable()[0] ?? panelRef.current)?.focus())
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && dismissable) {
        event.preventDefault()
        onClose?.()
        return
      }
      if (event.key !== 'Tab') return
      const items = [...focusable()]
      if (items.length === 0) {
        event.preventDefault()
        panelRef.current?.focus()
        return
      }
      const first = items[0]
      const last = items.at(-1)!
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      document.removeEventListener('keydown', onKeyDown)
      background.forEach((element) => { element.inert = false })
      previousFocus.current?.focus()
    }
  }, [dismissable, host, onClose, open])

  if (!open || !host) return null
  return createPortal(
    <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col justify-end">
      <button type="button" aria-label="关闭" className="animate-fade absolute inset-0 bg-ink/45" onClick={dismissable ? onClose : undefined} />
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label="操作面板" tabIndex={-1} style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }} className={cx('animate-sheet relative max-h-[88%] overflow-y-auto rounded-t-[28px] px-5 pt-3 outline-none', tone === 'dark' ? 'bg-forest text-on-forest' : 'bg-card')}>
        <div className={cx('mx-auto mb-4 h-1 w-10 rounded-full', tone === 'dark' ? 'bg-forest-3' : 'bg-line')} />
        {children}
      </div>
    </div>,
    host,
  )
}

interface ToastState {
  msg: string | null
  show: (msg: string) => void
  clear: () => void
}
const useToastStore = create<ToastState>((set) => ({ msg: null, show: (msg) => set({ msg }), clear: () => set({ msg: null }) }))
export const toast = (msg: string) => useToastStore.getState().show(msg)

export function Toaster() {
  const { msg, clear } = useToastStore()
  const { pathname } = useLocation()
  // a message belongs to the screen that raised it
  useEffect(() => clear, [pathname, clear])
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(clear, 2400)
    return () => clearTimeout(t)
  }, [msg, clear])
  if (!msg) return null
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-28 z-50 flex justify-center px-8" role="status" aria-live="polite">
      <div className="animate-fade rounded-2xl bg-ink px-4 py-3 text-center text-[13px] leading-5 text-white shadow-float">{msg}</div>
    </div>
  )
}

export function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-8 py-14 text-center">
      <Thumb size={64}>{icon}</Thumb>
      <div className="mt-4 text-[16px] font-medium">{title}</div>
      {hint && <div className="mt-1 text-[13px] leading-5 text-ink-3">{hint}</div>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Stat({ label, value, unit, tone = 'light', note }: { label: string; value: ReactNode; unit?: string; tone?: 'light' | 'dark'; note?: ReactNode }) {
  return (
    <div>
      <div className={cx('text-[12px]', tone === 'dark' ? 'text-on-forest-2' : 'text-ink-3')}>{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="num text-[26px] leading-none">{value}</span>
        {unit && <span className={cx('text-[12px]', tone === 'dark' ? 'text-on-forest-2' : 'text-ink-2')}>{unit}</span>}
      </div>
      {note && <div className="mt-1.5">{note}</div>}
    </div>
  )
}
