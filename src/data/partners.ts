import type { PkgType } from '../lib/rules'

export type PartnerCategory = 'life' | 'outdoor' | 'coffee' | 'grocery'
export type PartnerTone = 'forest' | 'leaf' | 'amber' | 'clay'

export interface Partner {
  id: string
  name: string
  mark: string
  category: PartnerCategory
  categoryLabel: string
  packaging: PkgType[]
  service: string
  tone: PartnerTone
}

/** Fictional merchants used by the local consumer prototype. */
export const PARTNERS: Partner[] = [
  {
    id: 'hemu',
    name: '禾木生活',
    mark: '禾木',
    category: 'life',
    categoryLabel: '家居生活',
    packaging: ['bag'],
    service: '订单可选循环包装',
    tone: 'forest',
  },
  {
    id: 'shanye',
    name: '山野集',
    mark: '山野',
    category: 'outdoor',
    categoryLabel: '户外生活',
    packaging: ['bag'],
    service: '按商品体积匹配 M 或 L 号循环袋',
    tone: 'amber',
  },
  {
    id: 'qimu',
    name: '栖木咖啡',
    mark: '栖木',
    category: 'coffee',
    categoryLabel: '咖啡茶饮',
    packaging: ['bag'],
    service: '小件商品优先使用循环袋',
    tone: 'clay',
  },
  {
    id: 'qingning',
    name: '青柠超市',
    mark: '青柠',
    category: 'grocery',
    categoryLabel: '社区零售',
    packaging: ['bag'],
    service: '社区配送使用 L 号循环袋',
    tone: 'leaf',
  },
]

export const partnerById = (id: string | undefined) => PARTNERS.find((partner) => partner.id === id)
