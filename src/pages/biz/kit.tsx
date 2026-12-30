// 续途 B 端界面基础组件。视觉规范：续途蓝 #1D6FD6、背景 #F7F9FC、白卡 + 1px 边框 #E5EAF0、圆角 16px。
// 颜色只用 index.css 里 --color-xt-* 这组变量；文字沿用 App 的 ink 三级。
import type { ReactNode } from 'react'
import { ChevronRight, CircleAlert, CircleCheck, CircleDot, CircleMinus, TriangleAlert, type LucideIcon } from 'lucide-react'
import { cx } from '../../components/ui'

export type Tone = 'blue' | 'amber' | 'teal' | 'red' | 'gray'

const TAG: Record<Tone, string> = {
  blue: 'bg-xt-soft text-xt-ink',
  amber: 'bg-xt-warn-soft text-xt-warn-ink',
  teal: 'bg-xt-ok-soft text-xt-ok',
  red: 'bg-xt-bad-soft text-xt-bad-ink',
  gray: 'bg-xt-fill text-ink-2',
}
const DOT: Record<Tone, string> = { blue: 'bg-xt', amber: 'bg-xt-warn', teal: 'bg-xt-ok', red: 'bg-xt-bad', gray: 'bg-ink-3' }
export const toneDot = (tone: Tone) => DOT[tone]

export function Panel({ children, className, onClick, label }: { children: ReactNode; className?: string; onClick?: () => void; label?: string }) {
  const cls = cx('block rounded-2xl border border-xt-line bg-white text-left', className)
  if (onClick)
    return (
      <button type="button" onClick={onClick} aria-label={label} className={cx(cls, 'w-full transition-colors active:bg-xt-bg')}>
        {children}
      </button>
    )
  return <div className={cls}>{children}</div>
}

const TAG_ICON: Record<Tone, LucideIcon> = { blue: CircleDot, amber: CircleAlert, teal: CircleCheck, red: TriangleAlert, gray: CircleMinus }

/** 状态标签：小图标 + 文字的方角标签。图标跟着状态的性质走（进行中、要留意、已完成、有问题、不适用），颜色不单独承担含义。 */
export function Tag({ tone, children, dot = true, className }: { tone: Tone; children: ReactNode; dot?: boolean; className?: string }) {
  const Icon = TAG_ICON[tone]
  return (
    <span className={cx('inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[12px] font-medium whitespace-nowrap', TAG[tone], className)}>
      {dot && <Icon size={13} strokeWidth={2.1} aria-hidden />}
      {children}
    </span>
  )
}

/**
 * 卡片顶部的状态条：一整条带颜色的横条，左边「图标 + 状态」，右边一句说明。
 * 卡片的状态都用这个，不再在右上角放小标签。放在 `Panel className="p-4"` 里的第一个。
 */
export function Band({ tone, children, note }: { tone: Tone; children: ReactNode; note?: ReactNode }) {
  const Icon = TAG_ICON[tone]
  return (
    <div className={cx('-mx-4 -mt-4 mb-3.5 flex min-h-9 items-center gap-3 rounded-t-[15px] px-4 py-1.5 text-[13px]', TAG[tone])}>
      <span className="flex shrink-0 items-center gap-1.5 font-semibold whitespace-nowrap">
        <Icon size={15} strokeWidth={2.1} aria-hidden />
        {children}
      </span>
      {note && <span className="tnum min-w-0 flex-1 truncate text-right text-[12px] text-ink-2">{note}</span>}
    </div>
  )
}

const STATUS_INK: Record<Tone, string> = { blue: 'text-xt-ink', amber: 'text-xt-warn-ink', teal: 'text-xt-ok', red: 'text-xt-bad-ink', gray: 'text-ink-2' }

/** 列表行里的状态：不带底色的「图标 + 文字」。一行里只说状态，不抢正文。 */
export function Status({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  const Icon = TAG_ICON[tone]
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1 text-[12px] font-medium whitespace-nowrap', STATUS_INK[tone], className)}>
      <Icon size={14} strokeWidth={2.1} aria-hidden />
      {children}
    </span>
  )
}

/**
 * 快递公司端的状态：色块里一个图标，不写中文（用户点名要求状态只留图标）。
 * 传了 en 就在图标后面带一个英文词，变成胶囊（用户后来说「提示词可以放英文」）；不传就是只有图标的圆形。
 * 图标的形状跟着状态的性质走，所以不只靠颜色；中文状态名放在 aria-label 和 title 里，读屏和鼠标悬停时能读到。
 */
export function StatusIcon({ tone, label, en, size = 'md', className }: { tone: Tone; label: string; en?: string; size?: 'sm' | 'md'; className?: string }) {
  const Icon = TAG_ICON[tone]
  if (en)
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        className={cx('inline-flex shrink-0 items-center rounded-full font-medium whitespace-nowrap', size === 'md' ? 'h-8 gap-1.5 pr-3 pl-2.5 text-[12px]' : 'h-6 gap-1 pr-2 pl-1.5 text-[11px]', TAG[tone], className)}
      >
        <Icon size={size === 'md' ? 15 : 13} strokeWidth={2.1} aria-hidden />
        {en}
      </span>
    )
  return (
    <span role="img" aria-label={label} title={label} className={cx('grid shrink-0 place-items-center rounded-full', size === 'md' ? 'h-9 w-9' : 'h-6 w-6', TAG[tone], className)}>
      <Icon size={size === 'md' ? 18 : 14} strokeWidth={2.1} aria-hidden />
    </span>
  )
}

/**
 * 页面顶部的页签：下划线样式，贴在顶栏下面，滚动时停在顶部。数量用角标；alert 的角标是红色（异常、已满这类要处理的）。
 * 商家端和快递公司端每一页顶部的筛选和切换都用这一个，放在页面内边距是 p-4 的容器里的第一个。
 */
export function Tabs<T extends string>({ items, value, onChange, label }: { items: { id: T; label: string; count?: number; alert?: boolean }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="sticky top-0 z-10 -mx-4 -mt-4 flex border-b border-xt-line bg-white px-2">
      {items.map((it) => {
        const on = it.id === value
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(it.id)}
            className={cx('relative flex h-12 min-w-0 flex-1 items-center justify-center gap-1.5 text-[14px] whitespace-nowrap transition-colors', on ? 'font-semibold text-ink' : 'text-ink-2')}
          >
            {it.label}
            {it.count != null && it.count > 0 && (
              <span className={cx('tnum grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[11px] leading-none font-semibold', it.alert ? 'bg-xt-bad text-white' : on ? 'bg-xt text-white' : 'bg-xt-fill text-ink-2')}>
                {it.count}
              </span>
            )}
            {on && <span className="absolute bottom-0 left-1/2 h-[3px] w-7 -translate-x-1/2 rounded-full bg-xt" aria-hidden />}
          </button>
        )
      })}
    </div>
  )
}

const HINT: Record<Tone, { box: string; icon: string }> = {
  blue: { box: 'bg-xt-soft', icon: 'text-xt' },
  amber: { box: 'bg-xt-warn-soft', icon: 'text-xt-warn-ink' },
  gray: { box: 'bg-xt-fill', icon: 'text-ink-2' },
  teal: { box: 'bg-xt-ok-soft', icon: 'text-xt-ok' },
  red: { box: 'bg-xt-bad-soft', icon: 'text-xt-bad-ink' },
}

/**
 * 提示条：一个图标、一句「现在是什么情况 / 该怎么办」、一行补充说明。颜色只是辅助，含义都写在字上。
 * 操作有两种放法：action 是右边的一个按钮（一句话说得完的时候）；link 是整条可点，文字下面一行写去哪、右边一个箭头（说明比较长的时候）。
 */
export function Hint({ tone, icon: Icon, title, sub, action, link, className }: { tone: Tone; icon: LucideIcon; title: ReactNode; sub?: ReactNode; action?: ReactNode; link?: { label: string; onClick: () => void }; className?: string }) {
  const body = (
    <>
      <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white', HINT[tone].icon)} aria-hidden>
        <Icon size={18} strokeWidth={1.9} />
      </span>
      <span className="block min-w-0 flex-1">
        <span className="block text-[14px] leading-5 font-semibold text-ink">{title}</span>
        {sub && <span className="mt-0.5 block text-[12px] leading-4 text-ink-2">{sub}</span>}
        {link && <span className="mt-1.5 block text-[12px] leading-4 font-medium text-xt-ink">{link.label}</span>}
      </span>
      {action}
      {link && <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" aria-hidden />}
    </>
  )
  const cls = cx('flex w-full items-center gap-3 rounded-xl p-3 text-left', HINT[tone].box, className)
  return link ? (
    <button type="button" onClick={link.onClick} className={cx(cls, 'transition-opacity active:opacity-70')}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  )
}

/** 袋体编号、订单号：等宽字体 */
export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cx('font-mono tracking-tight', className)}>{children}</span>
}

export function Title({ children, right, className }: { children: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <div className={cx('flex items-center justify-between gap-3 px-1', className)}>
      <h2 className="text-[15px] font-semibold text-ink">{children}</h2>
      {right}
    </div>
  )
}

export function Demo({ children = '演示数据' }: { children?: ReactNode }) {
  return <span className="inline-flex h-5 shrink-0 items-center rounded border border-xt-line px-1.5 text-[10px] font-medium tracking-wide whitespace-nowrap text-ink-2">{children}</span>
}

export function Chip({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: ReactNode; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cx(
        'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors',
        active ? 'bg-xt text-white' : 'border border-xt-line bg-white text-ink-2',
      )}
    >
      {children}
      {count != null && <span className={cx('tnum', active ? 'text-white/85' : 'text-ink-3')}>{count}</span>}
    </button>
  )
}

export function Chips({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div role="group" aria-label={label} className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
      {children}
    </div>
  )
}

export function Seg<T extends string>({
  items,
  value,
  onChange,
  label,
  size = 'md',
  className,
}: {
  items: { id: T; label: string }[]
  value: T
  onChange: (v: T) => void
  label: string
  size?: 'sm' | 'md'
  className?: string
}) {
  return (
    <div role="group" aria-label={label} className={cx('flex rounded-xl bg-xt-fill p-1', className)}>
      {items.map((it) => {
        const on = it.id === value
        return (
          <button
            key={it.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(it.id)}
            className={cx(
              'flex-1 rounded-lg font-medium whitespace-nowrap transition-colors',
              size === 'sm' ? 'h-7 px-2.5 text-[12px]' : 'h-9 px-3 text-[13px]',
              on ? 'bg-white text-xt shadow-[0_0_0_1px_var(--color-xt-line)]' : 'text-ink-2',
            )}
          >
            {it.label}
          </button>
        )
      })}
    </div>
  )
}

export function Button({
  children,
  onClick,
  variant = 'primary',
  size = 'md',
  disabled,
  className,
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'secondary' | 'soft' | 'danger' | 'onBlue'
  size?: 'sm' | 'md'
  disabled?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cx(
        'inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl font-medium whitespace-nowrap transition-colors',
        size === 'sm' ? 'h-9 px-3.5 text-[13px]' : 'h-11 px-4 text-[14px]',
        variant === 'primary' && 'bg-xt text-white active:opacity-90',
        variant === 'secondary' && 'border border-xt-line bg-white text-ink active:bg-xt-bg',
        variant === 'soft' && 'bg-xt-soft text-xt active:opacity-80',
        variant === 'danger' && 'border border-xt-line bg-white text-xt-bad active:bg-xt-bad-soft',
        variant === 'onBlue' && 'bg-white text-xt active:opacity-90',
        disabled && 'pointer-events-none opacity-40',
        className,
      )}
    >
      {children}
    </button>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', checked ? 'bg-xt' : 'bg-xt-line')}
    >
      <span className={cx('absolute top-0.5 left-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
    </button>
  )
}

const BAR: Record<Tone, string> = { blue: 'bg-xt', amber: 'bg-xt-warn', teal: 'bg-xt-ok', red: 'bg-xt-bad', gray: 'bg-ink-3' }

/** 进度条；marker 用来标安全库存线这类阈值（0–1） */
/** rider：停在进度末端的小标志（比如网点占用条上的小货车），不传就没有。 */
export function Bar({ value, max, tone = 'blue', marker, label, rider }: { value: number; max: number; tone?: Tone; marker?: number; label: string; rider?: ReactNode }) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0
  return (
    <div className="relative" role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={max}>
      <div className="h-2 overflow-hidden rounded-full bg-xt-fill">
        <div className={cx('h-full rounded-full transition-[width] duration-300', BAR[tone])} style={{ width: `${ratio * 100}%` }} />
      </div>
      {marker != null && <span className="absolute -top-1 h-4 w-0.5 rounded-full bg-ink" style={{ left: `${Math.min(1, marker) * 100}%` }} aria-hidden />}
      {rider != null && (
        <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `clamp(13px, ${ratio * 100}%, calc(100% - 13px))` }} aria-hidden>
          {rider}
        </span>
      )}
    </div>
  )
}

export function Kv({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <div className="truncate text-[12px] text-ink-2">{label}</div>
      <div className="mt-0.5 truncate text-[15px] font-semibold text-ink">{children}</div>
    </div>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="px-1 text-center text-[12px] leading-5 text-ink-3">{children}</p>
}

export function Stepper({ value, onChange, label, step = 10, max = 200 }: { value: number; onChange: (v: number) => void; label: string; step?: number; max?: number }) {
  const btn = 'grid h-9 w-9 place-items-center rounded-lg border border-xt-line bg-white text-[18px] leading-none text-ink disabled:opacity-40'
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" aria-label={`${label}减少`} className={btn} disabled={value <= 0} onClick={() => onChange(Math.max(0, value - step))}>
        −
      </button>
      <span className="tnum w-10 text-center text-[15px] font-semibold" aria-live="polite">
        {value}
      </span>
      <button type="button" aria-label={`${label}增加`} className={btn} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
        +
      </button>
    </div>
  )
}
