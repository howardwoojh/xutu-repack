// 商家端四个一级 Tab：总览、订单、资产、我的
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Ban, Check, ChevronRight, CircleAlert, ClipboardList, PackagePlus, Ruler, ScanLine, Scale, ShoppingBag, TriangleAlert, Truck, Undo2, type LucideIcon } from 'lucide-react'
import { Art3D } from '../../components/art'
import { Sheet, cx, toast } from '../../components/ui'
import { BOUND_TODAY_BASE, MERCHANT, MONTH_ORDERS_BASE, RETURN_TABLE, TODAY_LABEL } from '../../biz/data'
import {
  COST,
  SIZES,
  SIZE_SPEC,
  bagIdOf,
  bindableSizes,
  checkSizes,
  costCompare,
  ratePct,
  stockLevel,
  stockTotal,
  yuan,
  type Order,
  type OrderStatus,
  type Size,
} from '../../biz/rules'
import { useBiz, type Result } from '../../biz/store'
import { Band, Bar, Button, Chip, Demo, Hint, Kv, Mono, Note, Panel, Seg, Stepper, Status, Tabs, Tag, Title, toneDot, type Tone } from './kit'

type Go = (tab: string) => void
const say = (r: Result) => toast(r.ok ? r.msg : r.reason)

const ORDER_FILTERS: OrderStatus[] = ['待绑定', '已绑袋', '异常']

/* ============ 总览 ============ */

export function MerchantOverview({ go }: { go: Go }) {
  const orders = useBiz((s) => s.orders)
  const stock = useBiz((s) => s.stock)
  const boundNow = useBiz((s) => s.boundNow)
  const set = useBiz((s) => s.set)
  const [sheet, setSheet] = useState<'check' | 'replenish' | null>(null)
  const [bindId, setBindId] = useState<string | null>(null)

  const available = SIZES.reduce((n, s) => n + stock[s].available, 0)
  const awaiting = SIZES.reduce((n, s) => n + stock[s].awaiting, 0)
  const abnormal = orders.filter((o) => o.status === '异常').length
  const todo = orders.filter((o) => o.status === '待绑定').length
  const sent = RETURN_TABLE.reduce((n, r) => n + r.sent, 0)
  const back = RETURN_TABLE.reduce((n, r) => n + r.back, 0)

  // 四张数据卡：标题、右上角圆形图标、大数字加单位、一句说明。只有「异常」在有异常时用红色，其余统一用蓝色。
  const kpis: { label: string; value: number; unit: string; sub: string; icon: LucideIcon; alert?: boolean; onClick: () => void }[] = [
    { label: '今日循环单', value: BOUND_TODAY_BASE + boundNow, unit: '单', sub: `待绑定 ${todo} 单`, icon: ClipboardList, onClick: () => (set({ orderFilter: '已绑袋' }), go('orders')) },
    { label: '可用袋', value: available, unit: '只', sub: SIZES.map((s) => `${s} 码 ${stock[s].available}`).join(' · '), icon: ShoppingBag, onClick: () => (set({ assetView: 'stock' }), go('assets')) },
    { label: '待回流', value: awaiting, unit: '只', sub: '已签收未归还', icon: Undo2, onClick: () => (set({ assetView: 'region' }), go('assets')) },
    { label: '异常', value: abnormal, unit: '单', sub: abnormal ? '需要处理' : '暂无异常', icon: TriangleAlert, alert: abnormal > 0, onClick: () => (set({ orderFilter: '异常' }), go('orders')) },
  ]

  const quickBind = () => {
    const next = orders.find((o) => bindableSizes(o, stock).length > 0)
    if (next) setBindId(next.id)
    else toast('没有可绑袋的订单：待绑定订单已处理完，或对应码型缺货')
  }

  return (
    <div className="space-y-4 p-4">
      {/* 开场：日期和门店名，下面直接是放大的门店模型，不套卡片 */}
      <section className="px-1">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] text-ink-2">{TODAY_LABEL}</span>
          <Demo />
        </div>
        <h1 className="mt-1 text-[20px] leading-snug font-semibold tracking-tight">{MERCHANT.name}</h1>
        <div className="-mt-1 -mb-3 flex justify-center">
          <Art3D name="store-hero" size={264} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        {kpis.map((k) => (
          <Panel key={k.label} onClick={k.onClick} className="p-4">
            <span className="flex items-start justify-between gap-2">
              <span className="pt-1 text-[13px] text-ink-2">{k.label}</span>
              <span className={cx('grid h-10 w-10 shrink-0 place-items-center rounded-full', k.alert ? 'bg-xt-bad-soft text-xt-bad-ink' : 'bg-xt-soft text-xt')} aria-hidden>
                <k.icon size={19} strokeWidth={1.75} />
              </span>
            </span>
            <span className="mt-1 flex items-baseline gap-1.5">
              <span className="tnum text-[32px] leading-10 font-semibold tracking-tight text-ink">{k.value}</span>
              <span className="text-[13px] text-ink-3">{k.unit}</span>
            </span>
            <span className="mt-2 block truncate text-[13px] font-medium text-ink">{k.sub}</span>
          </Panel>
        ))}
      </div>

      <Title>快捷操作</Title>
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: '扫码绑袋', art: 'scan' as const, onClick: quickBind },
          { label: '选袋校验', art: 'bag' as const, onClick: () => setSheet('check') },
          { label: '申领补货', art: 'bags' as const, onClick: () => setSheet('replenish') },
        ].map((q) => (
          <Panel key={q.label} onClick={q.onClick} className="flex flex-col items-center gap-2 px-2 py-4">
            <span className="grid h-11 w-11 place-items-center">
              <Art3D name={q.art} size={q.art === 'bags' ? 44 : 48} />
            </span>
            <span className="text-[13px] font-medium">{q.label}</span>
          </Panel>
        ))}
      </div>

      <Title right={<span className="text-[12px] text-ink-2">近 7 天 · 不含今天</span>}>回流率</Title>
      <Panel className="px-4 py-2">
        <table className="tnum w-full text-[13px]">
          <thead>
            <tr className="text-[12px] text-ink-2">
              <th scope="col" className="py-2 text-left font-normal">
                码型
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                发出
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                已回流
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                回流率
              </th>
            </tr>
          </thead>
          <tbody>
            {RETURN_TABLE.map((r) => {
              const low = r.back / r.sent < 0.8
              return (
                <tr key={r.size} className="border-t border-xt-line">
                  <th scope="row" className="py-2.5 text-left font-medium">
                    {r.size} 码
                  </th>
                  <td className="py-2.5 text-right">{r.sent}</td>
                  <td className="py-2.5 text-right">{r.back}</td>
                  <td className="py-2.5 text-right">
                    <span className={cx('font-semibold', low && 'text-xt-warn-ink')}>{ratePct(r.back, r.sent)}</span>
                    {low && <span className="ml-1 text-[11px] text-xt-warn-ink">偏低</span>}
                  </td>
                </tr>
              )
            })}
            <tr className="border-t border-xt-line">
              <th scope="row" className="py-2.5 text-left font-medium">
                合计
              </th>
              <td className="py-2.5 text-right">{sent}</td>
              <td className="py-2.5 text-right">{back}</td>
              <td className="py-2.5 text-right font-semibold">{ratePct(back, sent)}</td>
            </tr>
          </tbody>
        </table>
      </Panel>
      <Note>回流率 = 已回流 ÷ 发出。低于 80% 标为偏低。</Note>

      <BindSheet orderId={bindId} onClose={() => setBindId(null)} />
      <CheckSheet open={sheet === 'check'} onClose={() => setSheet(null)} />
      <ReplenishSheet open={sheet === 'replenish'} onClose={() => setSheet(null)} />
    </div>
  )
}

/* ============ 订单 ============ */

function OrderCard({ order, onBind, onCase, onRestock }: { order: Order; onBind: () => void; onCase: () => void; onRestock: () => void }) {
  const stock = useBiz((s) => s.stock)
  const res = checkSizes(order)
  const bindable = bindableSizes(order, stock)
  const rec = res.recommended
  const bindBtn = (
    <Button size="sm" onClick={onBind}>
      <ScanLine size={15} strokeWidth={2} />
      扫码绑定
    </Button>
  )

  let hint: ReactNode = null
  if (order.status === '待绑定') {
    if (res.banned) {
      hint = <Hint className="mt-3" tone="gray" icon={Ban} title={res.banned} sub="改用一次性包装发货，这单不计入循环单。" />
    } else if (bindable.length === 0) {
      hint = (
        <Hint
          className="mt-3"
          tone="amber"
          icon={PackagePlus}
          title={`${rec} 码缺货，暂时绑不了`}
          sub="先申领补货，到货后再绑。"
          action={
            <Button size="sm" variant="secondary" onClick={onRestock}>
              去补货
            </Button>
          }
        />
      )
    } else if (rec && stock[rec].available === 0) {
      hint = <Hint className="mt-3" tone="amber" icon={ShoppingBag} title={`${rec} 码缺货，改用 ${bindable[0]} 码`} sub="袋子偏大，但装得下。" action={bindBtn} />
    } else {
      // 其他码：能用的说「也可用」，装不下的说明原因
      const others = res.sizes
        .filter((x) => x.size !== rec)
        .map((x) => (x.allowed ? `${x.size} 码也可用` : `${x.size} 码装不下：${x.note.replace(/ (L|kg)$/, '\u00a0$1')}`))
        .join('；')
      hint = <Hint className="mt-3" tone="blue" icon={ShoppingBag} title={`推荐 ${rec} 码`} sub={others} action={bindBtn} />
    }
  } else if (order.status === '已绑袋') {
    hint = <Hint className="mt-3" tone="teal" icon={Check} title={`已绑 ${order.size} 码`} sub={<Mono>{order.bagId}</Mono>} />
  } else {
    hint = <Hint className="mt-3" tone="red" icon={TriangleAlert} title={order.issue} sub={<Mono>{order.bagId}</Mono>} link={{ label: '查看定责', onClick: onCase }} />
  }

  return (
    <Panel className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 text-[15px] leading-5 font-semibold">{order.goods}</div>
        <span className="tnum shrink-0 text-[12px] leading-5 text-ink-3">{order.placedAt}</span>
      </div>
      <div className="tnum mt-1 text-[12px] text-ink-2">
        <Mono>{order.id}</Mono> · {order.buyer} · {order.volumeL} L · {order.weightKg} kg
      </div>
      {hint}
    </Panel>
  )
}

export function MerchantOrders({ go }: { go: Go }) {
  const orders = useBiz((s) => s.orders)
  const stock = useBiz((s) => s.stock)
  const filter = useBiz((s) => s.orderFilter)
  const set = useBiz((s) => s.set)
  const [bindId, setBindId] = useState<string | null>(null)
  const list = orders.filter((o) => o.status === filter)
  const counts = { 待绑定: 0, 已绑袋: 0, 异常: 0 } as Record<OrderStatus, number>
  for (const o of orders) counts[o.status]++

  // 待绑定页签下面的一句话：这些单里有几单现在就能绑、几单缺货、几单不能用循环袋
  const todo = orders.filter((o) => o.status === '待绑定')
  const banned = todo.filter((o) => checkSizes(o).banned).length
  const ready = todo.filter((o) => bindableSizes(o, stock).length > 0).length
  const short = todo.length - banned - ready
  const summary = [ready > 0 && `${ready} 单现在就能绑袋`, short > 0 && `${short} 单缺货`, banned > 0 && `${banned} 单不能用循环袋`].filter(Boolean).join(' · ')

  return (
    <div className="space-y-3 p-4">
      <Tabs label="订单筛选" items={ORDER_FILTERS.map((f) => ({ id: f, label: f, count: counts[f], alert: f === '异常' }))} value={filter} onChange={(f) => set({ orderFilter: f })} />
      {filter === '待绑定' && summary && <p className="tnum px-1 text-[12px] text-ink-2">{summary}</p>}
      {list.length === 0 ? (
        <Panel className="flex flex-col items-center px-6 py-10 text-center">
          <Art3D name="clipboard" size={84} />
          <p className="mt-3 text-[14px] font-medium">没有「{filter}」的订单</p>
          <p className="mt-1 text-[12px] text-ink-2">{filter === '待绑定' ? '待绑定订单都处理完了。' : '换一个页签看看。'}</p>
        </Panel>
      ) : (
        list.map((o) => (
          <OrderCard
            key={o.id}
            order={o}
            onBind={() => setBindId(o.id)}
            onCase={() => {
              set({ casesOpen: true })
              go('me')
            }}
            onRestock={() => {
              set({ assetView: 'stock' })
              go('assets')
            }}
          />
        ))
      )}
      <BindSheet orderId={bindId} onClose={() => setBindId(null)} />
    </div>
  )
}

/* ============ 资产 ============ */

const LEVEL: Record<ReturnType<typeof stockLevel>, { tone: Tone; text: string; note: string }> = {
  ok: { tone: 'teal', text: '库存充足', note: '高于安全库存' },
  low: { tone: 'amber', text: '低于安全库存', note: '建议补货' },
  out: { tone: 'red', text: '缺货', note: '补货前不能绑这个码' },
}

export function MerchantAssets() {
  const stock = useBiz((s) => s.stock)
  const view = useBiz((s) => s.assetView)
  const replenish = useBiz((s) => s.replenish)
  const regions = useBiz((s) => s.regions)
  const set = useBiz((s) => s.set)
  const receive = useBiz((s) => s.receiveReplenish)
  const remind = useBiz((s) => s.remindRegion)
  const pickup = useBiz((s) => s.requestPickup)
  const [open, setOpen] = useState(false)

  return (
    <div className="space-y-3 p-4">
      <Tabs
        label="资产视图"
        items={[
          { id: 'stock', label: '库存状态' },
          { id: 'region', label: '区域回流' },
        ]}
        value={view}
        onChange={(v) => set({ assetView: v })}
      />

      {view === 'stock' ? (
        <>
          {SIZES.map((size) => {
            const s = stock[size]
            const total = stockTotal(s)
            const lv = LEVEL[stockLevel(s)]
            return (
              <Panel key={size} className="p-4">
                <Band tone={lv.tone} note={lv.note}>
                  {lv.text}
                </Band>
                <div className="flex items-center gap-2">
                  <span className="grid h-10 w-10 shrink-0 place-items-end justify-center">
                    <Art3D name="bag" size={size === 'M' ? 34 : 40} />
                  </span>
                  <span className="text-[17px] font-semibold">{size} 码</span>
                  <span className="tnum text-[12px] text-ink-2">
                    {SIZE_SPEC[size].volumeL} L / {SIZE_SPEC[size].weightKg} kg
                  </span>
                </div>
                <div className="tnum mt-3 flex items-baseline gap-1.5">
                  <span className="text-[26px] leading-none font-semibold tracking-tight">{s.available}</span>
                  <span className="text-[12px] text-ink-2">
                    只可用 · 共 {total} 只 · 安全库存 {s.safety}
                  </span>
                </div>
                <div className="mt-3">
                  <Bar value={s.available} max={total} tone={lv.tone === 'teal' ? 'blue' : lv.tone} marker={s.safety / total} label={`${size} 码可用库存`} />
                </div>
                <div className="tnum mt-3 grid grid-cols-3 gap-2 text-[12px] text-ink-2">
                  <span>在途 {s.inUse}</span>
                  <span className="text-center">待回流 {s.awaiting}</span>
                  <span className="text-right">清洁维修 {s.service}</span>
                </div>
              </Panel>
            )
          })}
          <Note>竖线为安全库存线。</Note>

          <Title
            className="pt-1"
            right={
              <Button size="sm" variant="soft" onClick={() => setOpen(true)}>
                <PackagePlus size={15} strokeWidth={2} />
                申领补货
              </Button>
            }
          >
            补货申请
          </Title>
          {replenish.map((r) => (
            <Panel key={r.id} className="flex items-center gap-3 p-4">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-xt-soft text-xt">
                <Truck size={18} strokeWidth={1.75} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2.5">
                  <Mono className="text-[13px] font-medium">{r.id}</Mono>
                  <Status tone={r.status === '已到货' ? 'teal' : 'blue'}>{r.status}</Status>
                </div>
                <div className="tnum mt-1 truncate text-[12px] text-ink-2">
                  {SIZES.filter((s) => r.qty[s] > 0)
                    .map((s) => `${s} ${r.qty[s]}`)
                    .join(' · ')}{' '}
                  · {r.eta}
                </div>
              </div>
              {r.status === '配送中' && (
                <Button size="sm" variant="secondary" onClick={() => say(receive(r.id))}>
                  模拟到货
                </Button>
              )}
            </Panel>
          ))}
        </>
      ) : (
        <>
          {regions.map((r) => {
            const tone: Tone = r.stuck >= 20 ? 'red' : r.stuck >= 10 ? 'amber' : 'teal'
            return (
              <Panel key={r.id} className="p-4">
                <Band tone={tone} note={tone === 'red' ? '滞留 20 只及以上' : tone === 'amber' ? '滞留 10 只及以上' : '滞留不到 10 只'}>
                  {tone === 'red' ? '滞留偏高' : tone === 'amber' ? '需关注' : '回流正常'}
                </Band>
                <div className="truncate text-[15px] font-semibold">{r.name}</div>
                <div className="tnum mt-3 grid grid-cols-3 gap-2">
                  <Kv label="滞留超 7 天">{r.stuck} 只</Kv>
                  <Kv label="回流率">{(r.rate * 100).toFixed(1)}%</Kv>
                  <Kv label="最久滞留">{r.longestDays} 天</Kv>
                </div>
                <div className="mt-3">
                  <Bar value={r.rate} max={1} tone={tone === 'teal' ? 'blue' : tone} label={`${r.name}回流率`} />
                </div>
                <div className="mt-3 flex gap-2">
                  <Button size="sm" variant="secondary" className="flex-1" disabled={r.reminded} onClick={() => say(remind(r.id))}>
                    {r.reminded ? '今日已提醒' : '发送回流提醒'}
                  </Button>
                  <Button size="sm" variant="soft" className="flex-1" disabled={!!r.pickupTaskId} onClick={() => say(pickup(r.id))}>
                    {r.pickupTaskId ? '已申请回收' : '申请上门回收'}
                  </Button>
                </div>
                {r.pickupTaskId && (
                  <p className="mt-2 text-[12px] text-ink-2">
                    已生成任务 <Mono>{r.pickupTaskId}</Mono>，切到快递公司端的「任务」可以看到。
                  </p>
                )}
              </Panel>
            )
          })}
          <Note>滞留指签收超过 7 天仍未回流的循环袋，按收件地址所在片区统计。</Note>
        </>
      )}
      <ReplenishSheet open={open} onClose={() => setOpen(false)} />
    </div>
  )
}

/* ============ 我的 ============ */

export function MerchantMe({ go }: { go: Go }) {
  const boundNow = useBiz((s) => s.boundNow)
  const cases = useBiz((s) => s.cases)
  const casesOpen = useBiz((s) => s.casesOpen)
  const replenish = useBiz((s) => s.replenish)
  const set = useBiz((s) => s.set)
  const reset = useBiz((s) => s.reset)
  const [scope, setScope] = useState<'order' | 'month'>('order')

  const monthOrders = MONTH_ORDERS_BASE + BOUND_TODAY_BASE + boundNow
  const c = costCompare(monthOrders)
  const carton = scope === 'order' ? c.carton : c.cartonTotal
  const loop = scope === 'order' ? c.loop : c.loopTotal
  const save = scope === 'order' ? c.savePerOrder : c.saveTotal
  const todo = cases.filter((x) => x.status === '待举证').length

  const rows = [
    { label: '异常定责', value: todo ? `${todo} 条待举证` : '无待办', alert: todo > 0, onClick: () => set({ casesOpen: true }) },
    {
      label: '补货记录',
      value: `${replenish.filter((r) => r.status === '配送中').length} 批配送中`,
      alert: false,
      onClick: () => (set({ assetView: 'stock' }), go('assets')),
    },
  ]

  return (
    <div className="space-y-4 p-4">
      <Panel className="flex items-center gap-3 p-4">
        <Art3D name="store" size={52} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-semibold">{MERCHANT.name}</div>
          <Mono className="text-[12px] text-ink-2">{MERCHANT.id}</Mono>
        </div>
        <Tag tone="blue" dot={false}>
          商家端
        </Tag>
      </Panel>

      <Title right={<Demo>模拟金额</Demo>}>成本对比</Title>
      <Panel className="p-4">
        <Seg
          label="成本口径"
          size="sm"
          items={[
            { id: 'order', label: '单均成本' },
            { id: 'month', label: `本月 ${monthOrders.toLocaleString('zh-CN')} 单` },
          ]}
          value={scope}
          onChange={setScope}
        />
        <div className="mt-4 space-y-3">
          {[
            { label: '一次性纸箱', cents: carton, tone: 'gray' as Tone },
            { label: '循环袋', cents: loop, tone: 'blue' as Tone },
          ].map((b) => (
            <div key={b.label}>
              <div className="flex items-baseline justify-between text-[13px]">
                <span className="flex items-center gap-1.5">
                  <span className={cx('h-2 w-2 rounded-full', toneDot(b.tone))} aria-hidden />
                  {b.label}
                </span>
                <span className="tnum font-semibold">{yuan(b.cents)}</span>
              </div>
              <div className="mt-1.5">
                <Bar value={b.cents} max={carton} tone={b.tone} label={`${b.label}成本`} />
              </div>
            </div>
          ))}
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl bg-xt-ok-soft px-3 py-2.5">
          <span className="text-[13px] text-ink">{scope === 'order' ? '每单节省' : '本月节省'}</span>
          <span className="tnum text-[15px] font-semibold text-xt-ok">
            {yuan(save)}
            <span className="ml-1.5 text-[12px] font-medium">省 {(c.saveRate * 100).toFixed(0)}%</span>
          </span>
        </div>
        <dl className="tnum mt-4 grid grid-cols-2 gap-x-4 text-[12px]">
          <div>
            <dt className="pb-1 font-medium text-ink">一次性纸箱</dt>
            {COST.carton.map((r) => (
              <dd key={r.item} className="flex justify-between border-t border-xt-line py-1.5 text-ink-2">
                <span>{r.item}</span>
                <span>{yuan(r.cents)}</span>
              </dd>
            ))}
          </div>
          <div>
            <dt className="pb-1 font-medium text-ink">循环袋</dt>
            {COST.loop.map((r) => (
              <dd key={r.item} className="flex justify-between border-t border-xt-line py-1.5 text-ink-2">
                <span>{r.item}</span>
                <span>{yuan(r.cents)}</span>
              </dd>
            ))}
          </div>
        </dl>
      </Panel>
      <Note>单均成本为演示假设，不代表真实报价。</Note>

      <Panel className="divide-y divide-xt-line px-4">
        {rows.map((r) => (
          <button key={r.label} type="button" onClick={r.onClick} className="flex w-full items-center gap-3 py-3.5 text-left">
            <span className="flex-1 text-[15px]">{r.label}</span>
            <span className={cx('tnum flex items-center gap-1 text-[13px]', r.alert ? 'font-medium text-xt-bad' : 'text-ink-2')}>
              {r.alert && <CircleAlert size={14} strokeWidth={2} />}
              {r.value}
            </span>
            <ChevronRight size={18} strokeWidth={1.75} className="text-ink-3" />
          </button>
        ))}
        <Link to="/identity" className="flex w-full items-center gap-3 py-3.5">
          <span className="flex-1 text-[15px]">切换身份</span>
          <Undo2 size={17} strokeWidth={1.75} className="text-ink-3" />
        </Link>
      </Panel>

      <Note>
        全部为演示数据，刷新页面会恢复初始状态。
        <button
          type="button"
          className="ml-1 text-ink-2 underline underline-offset-2"
          onClick={() => {
            reset()
            toast('演示数据已恢复到初始状态')
          }}
        >
          现在恢复
        </button>
      </Note>

      <CasesSheet open={casesOpen} onClose={() => set({ casesOpen: false })} />
    </div>
  )
}

/* ============ 弹层 ============ */

function ScanBox({ children, hint }: { children: ReactNode; hint: string }) {
  return (
    <div className="relative grid h-28 place-items-center overflow-hidden rounded-2xl bg-ink text-white">
      {['top-3 left-3 border-t-2 border-l-2 rounded-tl-lg', 'top-3 right-3 border-t-2 border-r-2 rounded-tr-lg', 'bottom-3 left-3 border-b-2 border-l-2 rounded-bl-lg', 'bottom-3 right-3 border-b-2 border-r-2 rounded-br-lg'].map(
        (c) => (
          <span key={c} className={cx('absolute h-5 w-5 border-white/70', c)} aria-hidden />
        ),
      )}
      <div className="text-center">
        {children}
        <div className="mt-1 text-[11px] text-white/70">{hint}</div>
      </div>
    </div>
  )
}

/** 扫码绑袋：选码 → 模拟扫码 → 绑定。禁用码和缺货码不可选。 */
function BindSheet({ orderId, onClose }: { orderId: string | null; onClose: () => void }) {
  const order = useBiz((s) => s.orders.find((o) => o.id === orderId))
  const stock = useBiz((s) => s.stock)
  const bagSeq = useBiz((s) => s.bagSeq)
  const bind = useBiz((s) => s.bind)
  const options = useMemo(() => (order ? bindableSizes(order, stock) : []), [order, stock])
  const [size, setSize] = useState<Size | null>(null)
  useEffect(() => setSize(null), [orderId])
  const chosen = size && options.includes(size) ? size : (options[0] ?? null)
  const res = order ? checkSizes(order) : null

  return (
    <Sheet open={!!orderId && !!order} onClose={onClose}>
      {order && res && (
        <div>
          <h2 className="text-[18px] font-semibold">扫码绑袋</h2>
          <p className="mt-1 text-[13px] text-ink-2">
            <Mono>{order.id}</Mono> · {order.goods}
          </p>

          <div className="mt-4 grid grid-cols-3 gap-2" role="group" aria-label="选择码型">
            {res.sizes.map((x) => {
              const out = stock[x.size].available === 0
              const usable = x.allowed && !out
              const on = chosen === x.size
              return (
                <button
                  key={x.size}
                  type="button"
                  aria-pressed={on}
                  disabled={!usable}
                  onClick={() => setSize(x.size)}
                  className={cx(
                    'rounded-2xl border p-3 text-left transition-colors',
                    on ? 'border-xt bg-xt-soft' : 'border-xt-line bg-white',
                    !usable && 'bg-xt-fill text-ink-3',
                  )}
                >
                  <span className="flex items-center gap-1 text-[17px] font-semibold">
                    {!usable && <Ban size={14} strokeWidth={2} />}
                    {x.size}
                  </span>
                  <span className={cx('mt-0.5 block text-[11px] leading-4', on ? 'text-xt' : 'text-ink-2')}>{!x.allowed ? x.note : out ? '无可用袋' : x.note}</span>
                  <span className="tnum mt-1 block text-[11px] text-ink-2">可用 {stock[x.size].available}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-4">
            <ScanBox hint="模拟扫码 · 未调用摄像头">
              <Mono className="text-[17px] font-medium">{chosen ? bagIdOf(chosen, bagSeq[chosen]) : '—'}</Mono>
            </ScanBox>
          </div>

          <Button
            className="mt-4 w-full"
            disabled={!chosen}
            onClick={() => {
              if (!chosen) return
              const r = bind(order.id, chosen)
              say(r)
              if (r.ok) onClose()
            }}
          >
            <ScanLine size={16} strokeWidth={2} />
            模拟扫码并绑定
          </Button>
          {!chosen && <p className="mt-2 text-center text-[12px] text-ink-2">没有可用的码型，请先申领补货。</p>}
        </div>
      )}
    </Sheet>
  )
}

const PRESETS = [
  { label: '围巾手套', volumeL: 5, weightKg: 0.8, restricted: false },
  { label: '马克杯 ×2', volumeL: 11, weightKg: 2.4, restricted: false },
  { label: '羽绒被', volumeL: 30, weightKg: 2.6, restricted: false },
  { label: '洗衣液', volumeL: 6, weightKg: 4.3, restricted: true },
  { label: '晾衣架', volumeL: 48, weightKg: 6, restricted: false },
]

/** 选袋校验：调体积、重量和是否含液体，实时看 M、L 两个码的结果 */
function CheckSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [volumeL, setVolume] = useState(11)
  const [weightKg, setWeight] = useState(2.4)
  const [liquid, setLiquid] = useState(false)
  const res = checkSizes({ volumeL, weightKg, restricted: liquid ? '液体' : null })

  return (
    <Sheet open={open} onClose={onClose}>
      <h2 className="text-[18px] font-semibold">选袋校验</h2>
      <p className="mt-1 text-[13px] text-ink-2">输入商品体积和重量，看哪个码型能用。</p>

      <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5">
        {PRESETS.map((p) => (
          <Chip
            key={p.label}
            active={p.volumeL === volumeL && p.weightKg === weightKg && p.restricted === liquid}
            onClick={() => {
              setVolume(p.volumeL)
              setWeight(p.weightKg)
              setLiquid(p.restricted)
            }}
          >
            {p.label}
          </Chip>
        ))}
      </div>

      <label className="mt-5 block">
        <span className="flex items-center justify-between text-[13px]">
          <span className="flex items-center gap-1.5 text-ink-2">
            <Ruler size={15} strokeWidth={1.75} />
            体积
          </span>
          <span className="tnum font-semibold">{volumeL} L</span>
        </span>
        <input type="range" min={1} max={60} step={1} value={volumeL} onChange={(e) => setVolume(Number(e.target.value))} className="mt-2 w-full accent-xt" />
      </label>
      <label className="mt-4 block">
        <span className="flex items-center justify-between text-[13px]">
          <span className="flex items-center gap-1.5 text-ink-2">
            <Scale size={15} strokeWidth={1.75} />
            重量
          </span>
          <span className="tnum font-semibold">{weightKg} kg</span>
        </span>
        <input type="range" min={0.2} max={20} step={0.1} value={weightKg} onChange={(e) => setWeight(Number(e.target.value))} className="mt-2 w-full accent-xt" />
      </label>
      <label className="mt-4 flex items-center justify-between gap-3 text-[13px]">
        <span className="text-ink-2">含液体</span>
        <input type="checkbox" checked={liquid} onChange={(e) => setLiquid(e.target.checked)} className="h-5 w-5 accent-xt" />
      </label>

      <div className="mt-5 space-y-2" aria-live="polite">
        {res.banned && (
          <Hint tone="gray" icon={Ban} title={res.banned} sub="改用一次性包装发货。" />
        )}
        {res.sizes.map((x) => (
          <div key={x.size} className="flex items-center justify-between gap-3 rounded-xl border border-xt-line px-3 py-2.5">
            <span className="tnum text-[13px]">
              <span className="text-[15px] font-semibold">{x.size} 码</span>
              <span className="ml-2 text-ink-2">
                {SIZE_SPEC[x.size].volumeL} L / {SIZE_SPEC[x.size].weightKg} kg
              </span>
            </span>
            <Status tone={x.recommended ? 'blue' : x.allowed ? 'gray' : 'red'}>{x.recommended ? '推荐' : x.allowed ? x.note : x.note === '禁用' ? '禁用' : `禁用 · ${x.note}`}</Status>
          </div>
        ))}
      </div>
    </Sheet>
  )
}

/** 申领补货：默认补到安全库存线 */
function ReplenishSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const stock = useBiz((s) => s.stock)
  const request = useBiz((s) => s.requestReplenish)
  const suggest = (size: Size) => Math.max(0, Math.ceil((stock[size].safety - stock[size].available) / 10) * 10)
  const [qty, setQty] = useState<Record<Size, number>>({ M: 0, L: 0 })
  useEffect(() => {
    if (open) setQty({ M: suggest('M'), L: suggest('L') })
    // 只在打开时带入建议量，之后由用户调整
  }, [open])
  const total = qty.M + qty.L

  return (
    <Sheet open={open} onClose={onClose}>
      <h2 className="text-[18px] font-semibold">申领补货</h2>
      <p className="mt-1 text-[13px] text-ink-2">已按安全库存带入建议数量，可以调整。</p>
      <div className="mt-4 divide-y divide-xt-line">
        {SIZES.map((size) => (
          <div key={size} className="flex items-center justify-between gap-3 py-3">
            <div>
              <div className="text-[15px] font-semibold">{size} 码</div>
              <div className="tnum text-[12px] text-ink-2">
                可用 {stock[size].available} · 安全库存 {stock[size].safety}
              </div>
            </div>
            <Stepper label={`${size} 码数量`} value={qty[size]} onChange={(v) => setQty((q) => ({ ...q, [size]: v }))} />
          </div>
        ))}
      </div>
      <Button
        className="mt-4 w-full"
        disabled={total === 0}
        onClick={() => {
          const r = request(qty)
          say(r)
          if (r.ok) onClose()
        }}
      >
        提交申请 · 共 {total} 只
      </Button>
    </Sheet>
  )
}

const CASE_TONE = { 待举证: 'amber', 定责中: 'blue', 已定责: 'gray' } as const

/** 异常定责：待举证的可以提交举证 */
function CasesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const cases = useBiz((s) => s.cases)
  const submit = useBiz((s) => s.submitEvidence)
  return (
    <Sheet open={open} onClose={onClose}>
      <h2 className="text-[18px] font-semibold">异常定责</h2>
      <p className="mt-1 text-[13px] text-ink-2">袋体丢失、破损或错绑时，由平台根据各方举证判定责任方。</p>
      <ul className="mt-3 divide-y divide-xt-line">
        {cases.map((c) => (
          <li key={c.id} className="py-3.5">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[15px] font-semibold">{c.type}</span>
              <Status tone={CASE_TONE[c.status]}>{c.status}</Status>
            </div>
            <Mono className="mt-1 block text-[12px] text-ink-2">
              {c.id} · {c.bagId}
            </Mono>
            <p className="mt-1 text-[13px] text-ink-2">{c.desc}</p>
            <div className="mt-2 flex items-center justify-between gap-3">
              <span className="tnum text-[12px] text-ink-2">
                {c.liable ? `责任方：${c.liable}` : '责任方待定'}
                {c.cents > 0 && ` · 涉及 ${yuan(c.cents)}`}
              </span>
              {c.status === '待举证' && (
                <Button size="sm" variant="soft" onClick={() => say(submit(c.id))}>
                  提交举证
                </Button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
