import type { PkgType } from '../lib/rules'
import { assetUrl } from '../lib/assets'

/* Product art. One palette, one light direction (top-left), no gradients. */

export function Logo({ tone = 'dark', size = 20 }: { tone?: 'dark' | 'light'; size?: number }) {
  const c = tone === 'dark' ? '#112b4a' : '#f7fbff'
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="续途 XUTU">
      <LogoMark size={size + 12} tone={tone} />
      <span style={{ color: c, fontSize: size, letterSpacing: '-0.03em' }} className="font-semibold">
        续途
      </span>
    </span>
  )
}

export function LogoMark({ size = 28, tone = 'dark' }: { size?: number; tone?: 'dark' | 'light' }) {
  const navy = tone === 'dark' ? '#112b4a' : '#f7fbff'
  const blue = tone === 'dark' ? '#1d6fd6' : '#91caf4'
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden>
      <path
        d="M2 11 15 2.5c1-.7 2.3.1 2.1 1.3L16 10h27c9 0 15 6.2 15 14s-6 14-15 14H27c-1.3 0-2.1-1.5-1.4-2.5l5.2-7.5H43c3 0 5.2-1.7 5.2-4S46 20 43 20H16l1.1 6.2c.2 1.2-1.1 2-2.1 1.3L2 19c-3-2-3-6 0-8Z"
        fill={blue}
      />
      <path
        d="m58 49-13 8.5c-1 .7-2.3-.1-2.1-1.3L44 50H17C8 50 2 43.8 2 36s6-14 15-14h16c1.3 0 2.1 1.5 1.4 2.5L29.2 32H17c-3 0-5.2 1.7-5.2 4s2.2 4 5.2 4h27l-1.1-6.2c-.2-1.2 1.1-2 2.1-1.3L58 41c3 2 3 6 0 8Z"
        fill={navy}
      />
    </svg>
  )
}

/** 循环袋。全站统一用 3D 物件（用户早先提供的实物照片仍在 public/images/，目前没有使用）。 */
export function BagArt({ size = 120, className }: { size?: number; className?: string }) {
  return <Art3D name="bag" size={size} className={className} />
}

/** 包装图。续途只有循环袋一种包装，type 留着是为了调用处不用改。 */
export const PkgArt = ({ size, className }: { type?: PkgType; size?: number; className?: string }) => <BagArt size={size} className={className} />

export function PinArt({ size = 120, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" className={className} aria-hidden>
      <ellipse cx="100" cy="184" rx="62" ry="8" fill="#112b4a" opacity="0.08" />
      {/* a tilted map tile */}
      <path d="M100 96 180 132 100 172 20 132Z" fill="#dcecf9" />
      <path d="M52 117 132 153M84 104l80 36M140 114 60 154" stroke="#f7fbff" strokeWidth="7" />
      <path d="M100 96 180 132 100 172 20 132Z" fill="none" stroke="#c5d9eb" strokeWidth="1.5" />
      {/* pin */}
      <path d="M100 26c-22 0-39 17-39 38 0 27 39 70 39 70s39-43 39-70c0-21-17-38-39-38Z" fill="#122f52" />
      <circle cx="100" cy="64" r="15" fill="#91caf4" />
    </svg>
  )
}

/**
 * Growth tree — five restrained stages driven by lifetime returns.
 * Geometry only: a trunk and round canopies, no faces, no cartoon detail.
 */
export const TREE_STAGES = [
  { min: 0, name: '种子' },
  { min: 1, name: '幼苗' },
  { min: 5, name: '小树' },
  { min: 10, name: '成树' },
  { min: 20, name: '繁茂' },
]
export function treeStage(returns: number) {
  let i = 0
  TREE_STAGES.forEach((s, idx) => {
    if (returns >= s.min) i = idx
  })
  return i
}

export function TreeArt({ stage, size = 180 }: { stage: number; size?: number }) {
  const canopy: [number, number, number, string][][] = [
    [],
    [
      [88, 132, 10, '#6bb382'],
      [112, 126, 12, '#3f8f5b'],
    ],
    [
      [100, 92, 26, '#3f8f5b'],
      [80, 112, 18, '#6bb382'],
      [122, 110, 17, '#2f7448'],
    ],
    [
      [100, 70, 34, '#3f8f5b'],
      [68, 96, 24, '#6bb382'],
      [134, 94, 24, '#2f7448'],
      [88, 108, 18, '#2f7448'],
      [116, 112, 16, '#6bb382'],
    ],
    [
      [100, 58, 38, '#3f8f5b'],
      [60, 86, 28, '#6bb382'],
      [142, 84, 28, '#2f7448'],
      [82, 104, 22, '#2f7448'],
      [122, 106, 22, '#6bb382'],
      [100, 90, 20, '#9ad8ac'],
      [46, 112, 14, '#3f8f5b'],
      [156, 112, 14, '#3f8f5b'],
    ],
  ]
  const trunkTop = [158, 136, 110, 96, 88][stage]
  return (
    <svg width={size} height={size} viewBox="0 0 200 200" role="img" aria-label={`环保成长树：${TREE_STAGES[stage].name}阶段`}>
      <path d="M30 168h140" stroke="#e5e2d9" strokeWidth="2" strokeLinecap="round" />
      <ellipse cx="100" cy="168" rx={30 + stage * 8} ry="5" fill="#dfeadd" />
      {stage === 0 ? (
        <ellipse cx="100" cy="162" rx="9" ry="6" fill="#56605a" />
      ) : (
        <path d={`M100 168V${trunkTop}`} stroke="#56605a" strokeWidth={2 + stage * 1.5} strokeLinecap="round" />
      )}
      {stage >= 3 && <path d="M100 132 78 110M100 124l24-18" stroke="#56605a" strokeWidth="3.500" strokeLinecap="round" />}
      {canopy[stage].map(([x, y, r, f], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={f} stroke="#fff" strokeWidth="2" />
      ))}
    </svg>
  )
}

/* ---------- 3D 物件 ---------- */

/** 宽高比不是 1:1 的场景图 */
const ART3D_RATIO: Record<string, number> = { bags: 800 / 640, return: 800 / 640, reward: 800 / 640, 'hero-home': 1040 / 720, 'hero-merchant': 1040 / 720, 'hero-courier': 1040 / 720, truck: 1040 / 720, 'truck-open': 1200 / 900, 'pack-track': 640 / 800, courier: 560 / 800, 'deposit-hero': 800 / 640, 'deposit-bag': 640 / 800, 'store-hero': 1000 / 840, 'truck-side': 1600 / 800 }

export type Art3DName =
  | 'avatar' | 'bag' | 'bag-white' | 'pack-bag' | 'pack-track' | 'courier' | 'deposit-free' | 'deposit-paid' | 'deposit-hero' | 'deposit-bag' | 'van' | 'truck' | 'truck-open' | 'truck-side' | 'store-hero' | 'locker' | 'store' | 'station' | 'recycle' | 'post' | 'phone' | 'coins' | 'pin' | 'tree' | 'gift' | 'scan' | 'clipboard' | 'chart' | 'wallet' | 'clean'
  | 'ticket' | 'bell' | 'trophy' | 'megaphone' | 'shield' | 'gear' | 'heart'
  | 'consumer' | 'bags' | 'return' | 'reward' | 'hero-home' | 'hero-merchant' | 'hero-courier'
  /** 兑换商品：每件商品一个模型，名称是 reward- 加商品编号，如 reward-r04 */
  | `reward-${string}`

/** 有整幅街景图的网点类型 */
export type StreetName = 'station' | 'locker' | 'recycle' | 'store' | 'post'

/**
 * 整幅 3D 街景：一条街、路口、河道，这个网点的建筑在正中，头顶一枚定位针。
 * 按网点类型各渲染一张，铺满容器。纯装饰，不代表真实街道。
 * - 不传 track：网点详情页顶部（public/3d/street-*.webp）。
 * - 传 track：包装追踪页顶部（public/3d/track-*.webp），取景更宽，路线从家画到网点，
 *   用户的循环袋立在它当前的位置：'home' 在家门口，'station' 在网点门口。
 */
export function Street3D({ name, track, className }: { name: StreetName; track?: 'home' | 'station'; className?: string }) {
  return (
    <img
      src={assetUrl(track ? `3d/track-${name}-${track}.webp` : `3d/street-${name}.webp`)}
      width={1170}
      height={1080}
      alt=""
      aria-hidden
      draggable={false}
      className={`pointer-events-none h-full w-full object-cover select-none ${className ?? ''}`}
    />
  )
}

/**
 * 续途 3D 物件，由 scripts/3d/render.py 用 Blender 渲染，统一的材质、灯光和机位。
 * 纯装饰：含义由旁边的文字承担，所以不带替代文字。size 是高度。
 */
export function Art3D({ name, size = 96, className }: { name: Art3DName; size?: number; className?: string }) {
  return (
    <img
      src={assetUrl(`3d/${name}.webp`)}
      width={Math.round(size * (ART3D_RATIO[name] ?? 1))}
      height={size}
      alt=""
      aria-hidden
      draggable={false}
      decoding="async"
      className={`pointer-events-none max-w-none shrink-0 object-contain select-none ${className ?? ''}`}
    />
  )
}
