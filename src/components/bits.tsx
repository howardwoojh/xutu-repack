import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Clock, Coffee, HandHeart, Heart, Leaf, Percent, ShoppingBag, Ticket } from 'lucide-react'
import { create } from 'zustand'
import type { RewardCat } from '../data/rewards'
import { distanceTo, typeLabel, type Station, type StationStatus } from '../data/stations'
import { distance, walkMin } from '../lib/format'
import type { PkgType } from '../lib/rules'
import { useStore } from '../store/useStore'
import { Art3D, PkgArt } from './art'
import { STATION_ART } from './MapCanvas'
import { cx, Meter, StationPill, Thumb } from './ui'

/** Carries "return at this station" from the map into the scan flow. Not persisted. */
export const useFlow = create<{ preferredStation: string | null; setPreferred: (id: string | null) => void }>((set) => ({
  preferredStation: null,
  setPreferred: (id) => set({ preferredStation: id }),
}))

export const CAT_ICON: Record<RewardCat, typeof Ticket> = {
  coupon: Ticket,
  coffee: Coffee,
  discount: Percent,
  daily: ShoppingBag,
  eco: Leaf,
  charity: HandHeart,
}
const CAT_TONE: Record<RewardCat, string> = {
  coupon: 'bg-leaf-soft text-forest',
  coffee: 'bg-[#ece4d6] text-[#5c4a2e]',
  discount: 'bg-mist text-ink',
  daily: 'bg-[#e6ebe9] text-forest-2',
  eco: 'bg-forest text-sprout',
  charity: 'bg-[#f1e6de] text-clay',
}

/**
 * 兑换商品的图。传了 id 就用这件商品的 3D 模型（public/3d/reward-<id>.webp），放在白色卡片上；
 * 没有模型时退回商品照片，再退回分类图标。
 */
export function RewardArt({
  id,
  artSize = 96,
  cat,
  image,
  alt = '',
  imageFit = 'cover',
  className,
  iconSize = 40,
}: {
  id?: string
  artSize?: number
  cat: RewardCat
  image?: string
  alt?: string
  imageFit?: 'cover' | 'contain'
  className?: string
  iconSize?: number
}) {
  if (id) {
    return (
      <div className={cx('grid place-items-center overflow-hidden rounded-inner bg-card shadow-card', className)}>
        <Art3D name={`reward-${id}`} size={artSize} />
      </div>
    )
  }
  if (image) {
    return (
      <div className={cx('overflow-hidden rounded-inner bg-card', className)}>
        <img
          src={image}
          alt={alt}
          loading="lazy"
          decoding="async"
          className={cx('h-full w-full', imageFit === 'contain' ? 'object-contain p-2' : 'object-cover')}
        />
      </div>
    )
  }
  const Icon = CAT_ICON[cat]
  return (
    <div className={cx('grid place-items-center rounded-inner', CAT_TONE[cat], className)}>
      <Icon size={iconSize} strokeWidth={1.25} />
    </div>
  )
}

export function PkgThumb({ type, size = 52 }: { type: PkgType; size?: number }) {
  return (
    <Thumb size={size} tone="mist">
      <PkgArt type={type} size={size * 0.78} />
    </Thumb>
  )
}

export function Avatar({ name, size = 44, tone = 'leaf' }: { name: string; size?: number; tone?: 'leaf' | 'forest' | 'mist' }) {
  return (
    <span
      style={{ width: size, height: size, fontSize: size * 0.4 }}
      className={cx('grid shrink-0 place-items-center rounded-full font-medium', tone === 'leaf' && 'bg-leaf-soft text-forest', tone === 'forest' && 'bg-forest-2 text-on-forest', tone === 'mist' && 'bg-mist text-ink-2')}
      aria-hidden
    >
      {name.slice(0, 1)}
    </span>
  )
}

export function useDistance() {
  const granted = useStore((s) => s.locationGranted)
  return (s: { x: number; y: number }) => (granted ? distanceTo(s) : null)
}

export function StationCard({
  station,
  status,
  to,
  onClick,
  selected,
  disabledReason,
  trailing,
}: {
  station: Station
  status: StationStatus
  to?: string
  onClick?: () => void
  selected?: boolean
  disabledReason?: string | null
  trailing?: ReactNode
}) {
  const dist = useDistance()(station)
  const used = useStore((s) => s.stationState[station.id]?.used ?? 0)
  const fav = useStore((s) => s.favorites.includes(station.id))
  const tone = status === 'available' ? 'leaf' : status === 'limited' ? 'amber' : 'clay'
  const body = (
    <>
      <div className="flex items-start gap-3">
        <Thumb tone={disabledReason ? 'mist' : 'leaf'}>
          <Art3D name={STATION_ART[station.type]} size={40} className={disabledReason ? 'opacity-60 grayscale' : undefined} />
        </Thumb>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-medium">{station.name}</span>
            {fav && <Heart size={13} className="shrink-0 fill-leaf text-leaf" aria-label="已收藏" />}
          </div>
          <div className="mt-0.5 truncate text-[13px] text-ink-3">
            {typeLabel(station.type)}
            {dist != null && ` · ${distance(dist)} · 步行约 ${walkMin(dist)} 分钟`}
          </div>
        </div>
        {trailing}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <StationPill status={status} />
        <span className="flex items-center gap-1 text-[12px] text-ink-2">
          <Clock size={13} strokeWidth={1.75} />
          {station.hours}
        </span>
      </div>
      {status !== 'closed' && (
        <div className="mt-3">
          <Meter value={used} max={station.capacity} tone={tone} />
          <div className="mt-1.5 flex justify-between text-[11px] text-ink-3">
            <span>回收容量</span>
            <span className="tnum">
              已用 {used} / {station.capacity}
            </span>
          </div>
        </div>
      )}
      {disabledReason && <div className="mt-3 rounded-xl bg-mist px-3 py-2 text-[12px] text-ink-2">{disabledReason}</div>}
    </>
  )
  const cls = cx('block w-full rounded-card bg-card p-4 text-left shadow-card transition', selected && 'ring-2 ring-forest', disabledReason && 'opacity-70')
  if (to)
    return (
      <Link to={to} className={cls}>
        {body}
      </Link>
    )
  if (onClick)
    return (
      <button type="button" onClick={onClick} className={cls} aria-pressed={selected} disabled={!!disabledReason}>
        {body}
      </button>
    )
  return <div className={cls}>{body}</div>
}
