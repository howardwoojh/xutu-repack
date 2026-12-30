import { cx } from './ui'
import type { Partner } from '../data/partners'

const TONE: Record<Partner['tone'], string> = {
  forest: 'bg-forest text-on-forest',
  leaf: 'bg-leaf-soft text-forest',
  amber: 'bg-amber-soft text-amber-ink',
  clay: 'bg-clay-soft text-clay-ink',
}
export function PartnerMark({ partner, size = 52, className }: { partner: Partner; size?: number; className?: string }) {
  return (
    <span
      style={{ width: size, height: size }}
      className={cx('grid shrink-0 place-items-center rounded-inner text-[13px] font-medium tracking-tight', TONE[partner.tone], className)}
      aria-hidden
    >
      {partner.mark}
    </span>
  )
}
