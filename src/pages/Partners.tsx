import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ChevronRight, CircleAlert, Gift, MapPin, PackageCheck, Search, ShoppingBag } from 'lucide-react'
import { PartnerMark } from '../components/PartnerMark'
import { PkgThumb } from '../components/bits'
import { Btn, Card, Chips, DemoTag, Empty, Page, Pill, PkgPill, Scroll, TopBar } from '../components/ui'
import { PARTNERS, partnerById, type PartnerCategory } from '../data/partners'
import { useStore } from '../store/useStore'
import { pkgTypeName } from '../store/types'

type Filter = 'all' | PartnerCategory

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'life', label: '家居' },
  { id: 'outdoor', label: '户外' },
  { id: 'coffee', label: '咖啡' },
  { id: 'grocery', label: '零售' },
]

const PARTNER_DETAILS: Record<string, { tagline: string; description: string; channel: string }> = {
  hemu: {
    tagline: '让日常配送少一件一次性包装',
    description: '演示订单在结算时可选择续途循环袋，签收后由用户通过平台网点归还。',
    channel: '线上商城 · 演示订单',
  },
  shanye: {
    tagline: '户外用品的包装也可以再次出发',
    description: '演示订单按商品体积匹配 M 号或 L 号循环袋，包装状态可在续途 App 中查看。',
    channel: '线上商城 · 部分商品',
  },
  qimu: {
    tagline: '从一袋咖啡豆开始继续循环',
    description: '演示咖啡豆订单可使用 M 号循环袋配送，归还后进入统一清洁与检修流程。',
    channel: '小程序 · 演示订单',
  },
  qingning: {
    tagline: '把社区配送变成更短的循环',
    description: '演示社区配送使用 L 号循环袋，归还网点与包装容量均为本地模拟数据。',
    channel: '社区配送 · 演示区域',
  },
}

export function Partners() {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const list = useMemo(() => {
    const key = query.trim().toLowerCase()
    return PARTNERS.filter((partner) => (filter === 'all' || partner.category === filter) && (!key || `${partner.name}${partner.categoryLabel}${partner.service}`.toLowerCase().includes(key)))
  }, [filter, query])

  return (
    <Page>
      <TopBar title="合作商家" backTo="/profile" />
      <div className="shrink-0 space-y-3 px-5 pb-3">
        <label className="flex h-12 items-center gap-3 rounded-full bg-card px-4 shadow-card">
          <Search size={18} strokeWidth={1.6} className="text-ink-3" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label="搜索合作商家" placeholder="搜索商家或品类" className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-3" />
        </label>
        <Chips items={FILTERS} value={filter} onChange={setFilter} className="-mx-5 px-5" />
      </div>

      <Scroll className="px-5 pb-6">
        <div className="mb-4 flex items-start justify-between gap-3 px-1">
          <p className="max-w-[260px] text-[13px] leading-5 text-ink-2">以下为消费者端原型中的演示合作商家，不代表真实商业合作。</p>
          <DemoTag />
        </div>

        {list.length === 0 ? (
          <Card>
            <Empty icon={<ShoppingBag size={26} strokeWidth={1.5} />} title="没有找到商家" hint="试试其他名称或分类。" />
          </Card>
        ) : (
          <Card className="divide-y divide-line px-4">
            {list.map((partner) => (
              <Link key={partner.id} to={`/partners/${partner.id}`} className="flex items-center gap-3 py-4">
                <PartnerMark partner={partner} size={56} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-medium">{partner.name}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-ink-3">{partner.categoryLabel} · {partner.service}</span>
                  <span className="mt-2 flex flex-wrap gap-1.5">
                    {partner.packaging.map((type) => <Pill key={type} tone="gray" className="h-6 px-2 text-[11px]">{pkgTypeName(type)}</Pill>)}
                  </span>
                </span>
                <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              </Link>
            ))}
          </Card>
        )}
      </Scroll>
    </Page>
  )
}

export function PartnerDetail() {
  const { id } = useParams()
  const partner = partnerById(id)
  const packages = useStore((state) => state.packages)

  if (!partner)
    return (
      <Page>
        <TopBar title="商家详情" backTo="/partners" />
        <Empty icon={<CircleAlert size={26} strokeWidth={1.5} />} title="没有找到这个商家" />
      </Page>
    )

  const related = packages.filter((pkg) => pkg.merchant === partner.name)
  const detail = PARTNER_DETAILS[partner.id]
  const services = [
    { icon: ShoppingBag, title: '下单时选择', body: partner.service },
    { icon: MapPin, title: '全网点归还', body: '签收后可在续途 App 中查找支持该类型的演示网点。' },
    { icon: Gift, title: '归还后发放积分', body: '通过网点核验后，按平台统一积分规则结算。' },
  ]

  return (
    <Page>
      <TopBar title="商家详情" backTo="/partners" />
      <Scroll className="space-y-4 px-5 pb-6">
        <Card tone="forest" className="p-5">
          <div className="flex items-start gap-4">
            <PartnerMark partner={partner} size={68} className="bg-card text-forest" />
            <div className="min-w-0 flex-1">
              <div className="text-[22px] font-normal">{partner.name}</div>
              <div className="mt-1 text-[13px] text-on-forest-2">{partner.categoryLabel} · {detail.channel}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {partner.packaging.map((type) => <Pill key={type} tone="dark">{pkgTypeName(type)}</Pill>)}
              </div>
            </div>
          </div>
          <p className="mt-5 text-[20px] leading-7 tracking-tight">{detail.tagline}</p>
          <p className="mt-3 text-[13px] leading-6 text-on-forest-2">{detail.description}</p>
          <DemoTag tone="dark" className="mt-4">演示合作信息</DemoTag>
        </Card>

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">合作服务</h2>
          <Card className="divide-y divide-line px-4">
            {services.map((service) => (
              <div key={service.title} className="flex gap-3 py-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-leaf-soft text-forest">
                  <service.icon size={18} strokeWidth={1.65} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-medium">{service.title}</div>
                  <p className="mt-1 text-[13px] leading-5 text-ink-2">{service.body}</p>
                </div>
              </div>
            ))}
          </Card>
        </section>

        <Card className="p-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-[15px] font-medium">归还权益</div>
              <div className="mt-1 text-[13px] leading-5 text-ink-2">当前原型使用积分激励，未启用商家现金押金或退款。</div>
            </div>
            <DemoTag />
          </div>
          <Btn variant="secondary" size="md" to="/rules" className="mt-4">查看积分规则</Btn>
        </Card>

        <section>
          <h2 className="mb-3 flex items-center justify-between px-1 text-[17px] font-medium">
            <span>我的相关包装</span>
            <span className="text-[12px] font-normal text-ink-3">{related.length} 件</span>
          </h2>
          {related.length ? (
            <Card className="divide-y divide-line px-4">
              {related.map((pkg) => (
                <Link key={pkg.id} to={`/packages/${pkg.id}`} className="flex items-center gap-3 py-3.5">
                  <PkgThumb type={pkg.type} size={44} />
                  <span className="min-w-0 flex-1">
                    <span className="num block truncate text-[16px]">{pkg.id}</span>
                    <span className="mt-0.5 block truncate text-[12px] text-ink-3">{pkg.item} · 第 {pkg.cycle} 次循环</span>
                  </span>
                  <PkgPill status={pkg.status} />
                </Link>
              ))}
            </Card>
          ) : (
            <Card>
              <Empty icon={<PackageCheck size={24} strokeWidth={1.5} />} title="暂无相关包装" />
            </Card>
          )}
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Btn to="/scan" size="md">扫码归还</Btn>
          <Btn to="/map" variant="secondary" size="md">查找网点</Btn>
        </div>
      </Scroll>
    </Page>
  )
}
