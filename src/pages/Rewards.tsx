import { useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowDownLeft, ArrowUpRight, Check, ChevronRight, Copy, Crown, Gift, History, Info, Lock, Search, SlidersHorizontal, Ticket, WalletCards, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Art3D, type Art3DName } from '../components/art'
import { CAT_ICON, RewardArt } from '../components/bits'
import { Btn, Card, Chips, cx, DemoTag, Empty, Field, Footer, IconBtn, Meter, Page, Pill, Scroll, Segmented, Sheet, Thumb, toast, Toggle, TopBar } from '../components/ui'
import { catLabel, REWARD_CATS, REWARDS, rewardById, type Reward, type RewardCat } from '../data/rewards'
import { date, dateTime, monthLabel, n } from '../lib/format'
import { POINTS, TIERS, tierRank, type LedgerEntry } from '../lib/rules'
import { couponStatus, useDepositSummary, useStore, useSummary } from '../store/useStore'
import type { Coupon } from '../store/types'

/** One place decides whether a reward can be redeemed, and why not. */
function useRedeemState(r: Reward | undefined) {
  const stock = useStore((s) => (r ? (s.stock[r.id] ?? 0) : 0))
  const coupons = useStore((s) => s.coupons)
  const sum = useSummary()
  if (!r) return { ok: false as const, label: '商品不存在', stock: 0 }
  const owned = coupons.filter((c) => c.rewardId === r.id).length
  if (stock <= 0) return { ok: false as const, label: '已兑完', stock }
  if (r.tierMin && tierRank(sum.tier.id) < tierRank(r.tierMin)) return { ok: false as const, label: `需 ${TIERS[tierRank(r.tierMin)].name} 及以上`, stock }
  if (r.limitPerUser && owned >= r.limitPerUser) return { ok: false as const, label: `每人限兑 ${r.limitPerUser} 张，已达上限`, stock }
  if (sum.balance < r.cost) return { ok: false as const, label: `积分不足，还差 ${n(r.cost - sum.balance)}`, stock }
  return { ok: true as const, label: '立即兑换', stock }
}

/** 商品卡：白卡片上一件 3D 商品，下面是名称、商家、积分，右下角的「兑换」按钮直接去兑换确认。 */
function RewardCard({ r }: { r: Reward }) {
  const st = useRedeemState(r)
  const out = st.stock <= 0
  return (
    <article className={cx('relative rounded-card bg-card shadow-card', out && 'opacity-60')}>
      <Link to={`/rewards/${r.id}`} className="flex h-full flex-col p-3">
        <div className="grid h-[120px] place-items-center">
          <Art3D name={`reward-${r.id}`} size={116} />
        </div>
        <div className="mt-1 line-clamp-2 text-[14px] leading-5">{r.title}</div>
        <div className="mt-0.5 truncate text-[12px] text-ink-3">{r.merchant}</div>
        <div className="mt-auto flex h-[52px] items-baseline gap-1 pt-5 pr-[62px]">
          <span className="num text-[20px]">{n(r.cost)}</span>
          <span className="text-[12px] text-ink-3">积分</span>
        </div>
      </Link>
      {out ? (
        <Pill tone="gray" className="absolute top-3 left-3">已兑完</Pill>
      ) : r.tierMin ? (
        <Pill tone="forest" className="absolute top-3 left-3">
          <Crown size={12} /> 会员专属
        </Pill>
      ) : st.stock <= 10 ? (
        <Pill tone="amber" className="absolute top-3 left-3">仅剩 {st.stock}</Pill>
      ) : null}
      {/* 点了直接去兑换确认页，所以按钮写动词「兑换」；加号容易被理解成加入购物车或加数量 */}
      {st.ok ? (
        <Link
          to={`/rewards/${r.id}/confirm`}
          aria-label={`兑换 ${r.title}`}
          className="motion-control absolute right-3 bottom-3 grid h-10 min-w-[58px] place-items-center rounded-full bg-forest px-4 text-[13px] font-medium text-white transition-transform duration-200 ease-out active:scale-95"
        >
          兑换
        </Link>
      ) : (
        // 不能兑换时按钮置灰，原因在商品详情页里写明
        <span aria-hidden className="absolute right-3 bottom-3 grid h-10 min-w-[58px] place-items-center rounded-full bg-mist px-4 text-[13px] text-ink-3">
          {r.tierMin && !out && st.label.startsWith('需') ? <Lock size={16} strokeWidth={1.75} /> : '兑换'}
        </span>
      )}
    </article>
  )
}

export function Rewards() {
  const sum = useSummary()
  const stock = useStore((s) => s.stock)
  const [cat, setCat] = useState<'all' | RewardCat>('all')
  const [affordable, setAffordable] = useState(false)
  const [sort, setSort] = useState<'default' | 'low'>('default')
  const [query, setQuery] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const unused = useStore((s) => s.coupons.filter((c) => couponStatus(c) === 'unused').length)

  const list = useMemo(() => {
    const q = query.trim().toLowerCase()
    let l = REWARDS.filter((r) => cat === 'all' || r.cat === cat)
    if (q) l = l.filter((r) => `${r.title} ${r.merchant}`.toLowerCase().includes(q))
    if (affordable) l = l.filter((r) => r.cost <= sum.balance && (stock[r.id] ?? 0) > 0)
    if (sort === 'low') l = [...l].sort((a, b) => a.cost - b.cost)
    return l
  }, [cat, affordable, sort, query, sum.balance, stock])

  const filterOn = affordable || sort !== 'default'

  const links: { to: string; label: string; art: Art3DName; count?: number }[] = [
    { to: '/points', label: '积分明细', art: 'wallet' },
    { to: '/coupons', label: '优惠券', art: 'ticket', count: unused },
    { to: '/community', label: '赚积分', art: 'trophy' },
    { to: '/rules', label: '积分规则', art: 'clipboard' },
  ]

  return (
    <Page>
      <Scroll className="px-5 pb-4">
        {/* 我的积分在右上角，点了看积分明细 */}
        <header className="flex items-start justify-between gap-3 pt-2 pb-4">
          <div className="min-w-0">
            <h1 className="text-[26px] font-normal tracking-tight">积分兑换</h1>
            <DemoTag className="mt-1.5">演示商家与商品</DemoTag>
          </div>
          <Link to="/points" aria-label={`我的积分 ${n(sum.balance)}，查看积分明细`} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-card pr-4 pl-2.5 shadow-card">
            <Art3D name="coins" size={26} />
            <span className="num text-[20px] leading-none">{n(sum.balance)}</span>
            <span className="text-[12px] text-ink-3">积分</span>
          </Link>
        </header>

        {/* 四个入口：每个一块白色方块，3D 物件和名字都在方块里面（用户点名：字在里面，不在外面） */}
        <nav aria-label="积分相关入口" className="grid grid-cols-4 gap-2.5">
          {links.map((l) => (
            <Link key={l.to} to={l.to} className="relative flex min-w-0 flex-col items-center gap-1.5 rounded-card bg-card px-1 pt-3 pb-2.5 text-[12px] shadow-card">
              <Art3D name={l.art} size={40} />
              <span className="whitespace-nowrap">{l.label}</span>
              {!!l.count && (
                <span aria-label={`${l.count} 张可用`} className="tnum absolute top-1.5 right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-leaf px-1 text-[11px] leading-none text-white">
                  {l.count}
                </span>
              )}
            </Link>
          ))}
        </nav>

        {/* 会员等级和升级进度 */}
        <Link to="/tiers" className="mt-4 block rounded-card bg-card p-4 shadow-card">
          <div className="flex items-center justify-between gap-3">
            <span className="text-[15px]">{sum.tier.name}</span>
            <span className="flex items-center gap-0.5 text-[12px] text-ink-3">
              会员等级 <ChevronRight size={15} />
            </span>
          </div>
          {sum.next && (
            <>
              <div className="mt-3">
                <Meter value={sum.impact.count - sum.tier.min} max={sum.next.min - sum.tier.min} />
              </div>
              <div className="mt-2 text-[12px] text-ink-2">
                累计归还 {sum.impact.count} 件 · 再归还 {sum.next.min - sum.impact.count} 件升级为 {sum.next.name}
              </div>
            </>
          )}
        </Link>

        {/* 搜索和筛选 */}
        <div className="mt-6 flex items-center gap-2">
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-card pr-1.5 pl-4 shadow-card focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-leaf">
            <Search size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索商品或商家"
              aria-label="搜索商品或商家"
              enterKeyHint="search"
              className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-ink-3"
            />
            {query && (
              <button type="button" aria-label="清除搜索" onClick={() => setQuery('')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-ink-2">
                <X size={16} strokeWidth={1.75} />
              </button>
            )}
          </label>
          <button
            type="button"
            aria-label={filterOn ? '筛选和排序（已启用）' : '筛选和排序'}
            onClick={() => setFilterOpen(true)}
            className="motion-control relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-forest text-white transition-transform duration-200 ease-out active:scale-95"
          >
            <SlidersHorizontal size={19} strokeWidth={1.75} />
            {filterOn && <span className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full bg-sprout ring-2 ring-forest" aria-hidden />}
          </button>
        </div>

        <Chips items={[{ id: 'all' as const, label: '全部' }, ...REWARD_CATS]} value={cat} onChange={setCat} className="-mx-5 mt-3 px-5" />

        {list.length === 0 ? (
          <Empty icon={<Gift size={26} strokeWidth={1.5} />} title={query.trim() ? '没有找到相关商品' : '暂时没有可兑换的商品'} hint={query.trim() ? '换个关键词，或清除搜索看看全部商品。' : '多归还几件包装，或关闭筛选看看全部商品。'} />
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3">
            {list.map((r) => (
              <RewardCard key={r.id} r={r} />
            ))}
          </div>
        )}
      </Scroll>

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)}>
        <h2 className="text-[18px] font-medium">筛选和排序</h2>
        <label className="mt-5 flex items-center justify-between gap-3 text-[15px]">
          只看我能兑换的
          <Toggle checked={affordable} onChange={setAffordable} label="只看我能兑换的" />
        </label>
        <div className="mt-5 text-[13px] text-ink-3">排序</div>
        <div className="mt-2">
          <Segmented
            items={[
              { id: 'default' as const, label: '默认排序' },
              { id: 'low' as const, label: '积分从低到高' },
            ]}
            value={sort}
            onChange={setSort}
          />
        </div>
        <Btn className="mt-6" onClick={() => setFilterOpen(false)}>
          查看 {list.length} 件商品
        </Btn>
      </Sheet>
    </Page>
  )
}

export function RewardDetail() {
  const { id } = useParams()
  const r = rewardById(id)
  const st = useRedeemState(r)
  const sum = useSummary()
  if (!r) return <Navigate to="/rewards" replace />
  return (
    <Page>
      <TopBar title="商品详情" />
      <Scroll className="px-5 pb-4">
        <RewardArt id={r.id} artSize={196} cat={r.cat} className="h-[220px] rounded-card" />
        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Pill tone="outline">{catLabel(r.cat)}</Pill>
          {r.tierMin && (
            <Pill tone="forest">
              <Crown size={12} /> {TIERS[tierRank(r.tierMin)].name} 专属
            </Pill>
          )}
          <DemoTag>演示商品</DemoTag>
        </div>
        <h1 className="mt-3 text-[24px] leading-8 font-normal tracking-tight">{r.title}</h1>
        <div className="mt-1 text-[14px] text-ink-3">{r.merchant}</div>

        <Card className="mt-5 p-5">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-[12px] text-ink-3">所需积分</div>
              <div className="num mt-1 text-[36px] leading-none">{n(r.cost)}</div>
            </div>
            <div className="text-right text-[12px] text-ink-3">
              我的积分
              <div className="tnum mt-1 text-[15px] text-ink">{n(sum.balance)}</div>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-5">
            <Field label="库存">{r.cat === 'charity' ? '不限' : st.stock > 0 ? `剩余 ${n(st.stock)}` : '已兑完'}</Field>
            <Field label="有效期">{r.validDays ? `兑换后 ${r.validDays} 天` : '长期有效'}</Field>
          </div>
        </Card>

        <section className="mt-6 px-1">
          <h2 className="text-[15px] font-medium">商品说明</h2>
          <p className="mt-2 text-[14px] leading-6 text-ink-2">{r.desc}</p>
        </section>
        <section className="mt-6 px-1">
          <h2 className="text-[15px] font-medium">使用规则</h2>
          <ul className="mt-2 space-y-2">
            {r.terms.map((t) => (
              <li key={t} className="flex gap-2 text-[14px] leading-6 text-ink-2">
                <span className="mt-[11px] h-1 w-1 shrink-0 rounded-full bg-ink-3" />
                {t}
              </li>
            ))}
          </ul>
        </section>
      </Scroll>
      <Footer className="border-t border-line bg-card">
        <Btn disabled={!st.ok} to={`/rewards/${r.id}/confirm`}>
          {!st.ok && r.tierMin && st.label.startsWith('需') && <Lock size={16} strokeWidth={1.75} />}
          {st.label}
        </Btn>
      </Footer>
    </Page>
  )
}

const FAIL_COPY = {
  insufficient: '积分不足，无法兑换',
  soldout: '手慢了，这件商品刚刚兑完',
  limit: '已达到每人兑换上限',
  tier: '当前会员等级不满足兑换条件',
  duplicate: '这笔兑换已提交，请勿重复操作',
  unknown: '商品不存在',
}

export function RedeemConfirm() {
  const { id } = useParams()
  const nav = useNavigate()
  const r = rewardById(id)
  const st = useRedeemState(r)
  const sum = useSummary()
  const redeem = useStore((s) => s.redeem)
  // one request id per visit: a double tap can never create two orders
  const requestId = useRef(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`)
  const [busy, setBusy] = useState(false)
  if (!r) return <Navigate to="/rewards" replace />

  const submit = () => {
    if (busy) return
    setBusy(true)
    const res = redeem(r.id, requestId.current)
    if (res.ok) nav(`/redeemed/${res.couponId}`, { replace: true })
    else {
      toast(FAIL_COPY[res.reason])
      setBusy(false)
    }
  }

  return (
    <Page>
      <TopBar title="兑换确认" />
      <Scroll className="px-5 pb-4">
        <Card className="flex items-center gap-4 p-4">
          <RewardArt id={r.id} artSize={70} cat={r.cat} className="h-20 w-20 shrink-0" />
          <div className="min-w-0">
            <div className="line-clamp-2 text-[16px] leading-6 font-medium">{r.title}</div>
            <div className="mt-1 truncate text-[13px] text-ink-3">{r.merchant}</div>
          </div>
        </Card>

        <Card className="mt-4 p-5">
          <dl className="space-y-4 text-[15px]">
            <div className="flex justify-between">
              <dt className="text-ink-2">当前积分</dt>
              <dd className="tnum">{n(sum.balance)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-ink-2">本次扣减</dt>
              <dd className="tnum">−{n(r.cost)}</dd>
            </div>
            <div className="flex items-baseline justify-between border-t border-line pt-4">
              <dt className="font-medium">兑换后余额</dt>
              <dd className={cx('num text-[28px] leading-none', sum.balance - r.cost < 0 && 'text-clay')}>{n(Math.max(0, sum.balance - r.cost))}</dd>
            </div>
          </dl>
        </Card>

        <div className="mt-4 flex gap-3 rounded-card bg-mist p-4 text-[13px] leading-5 text-ink-2">
          <Info size={18} strokeWidth={1.6} className="mt-0.5 shrink-0" />
          <p>
            {r.cat === 'charity' ? '捐赠后将生成电子证书，积分不可退回。' : `兑换后券会放入「我的优惠券」，${r.validDays} 天内有效，积分不可退回。`}
            原型不涉及真实支付与结算。
          </p>
        </div>
      </Scroll>
      <Footer className="border-t border-line bg-card">
        <Btn disabled={!st.ok || busy} onClick={submit}>
          {st.ok ? `确认兑换 · ${n(r.cost)} 积分` : st.label}
        </Btn>
      </Footer>
    </Page>
  )
}

function CouponCard({ c, to }: { c: Coupon; to?: string }) {
  const st = couponStatus(c)
  const Icon = CAT_ICON[c.cat]
  const dim = st !== 'unused'
  const inner = (
    <div className={cx('flex items-stretch', dim && 'opacity-60')}>
      <div className="flex min-w-0 flex-1 items-center gap-3 p-4">
        <Thumb tone={dim ? 'mist' : 'leaf'}>
          <Icon size={20} strokeWidth={1.5} />
        </Thumb>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[15px] font-medium">{c.title}</div>
          <div className="mt-0.5 truncate text-[12px] text-ink-3">{c.merchant}</div>
          <div className="mt-1 text-[12px] text-ink-2">
            {c.cat === 'charity' ? `捐赠于 ${date(c.redeemedAt)}` : st === 'used' ? `已于 ${date(c.usedAt ?? c.redeemedAt)} 使用` : st === 'expired' ? `已于 ${date(c.expiresAt!)} 过期` : `有效期至 ${date(c.expiresAt!)}`}
          </div>
        </div>
      </div>
      <div className="flex w-[76px] shrink-0 flex-col items-center justify-center border-l border-dashed border-line text-[12px] text-ink-2">
        {c.cat === 'charity' ? '证书' : st === 'unused' ? '去使用' : st === 'used' ? '已使用' : '已过期'}
      </div>
    </div>
  )
  return to ? (
    <Link to={to} className="block rounded-card bg-card shadow-card">
      {inner}
    </Link>
  ) : (
    <div className="rounded-card bg-card shadow-card">{inner}</div>
  )
}

export function RedeemSuccess() {
  const { cid } = useParams()
  const c = useStore((s) => s.coupons.find((x) => x.id === cid))
  const sum = useSummary()
  if (!c) return <Navigate to="/coupons" replace />
  return (
    <Page>
      <Scroll className="px-5 pt-10 pb-4">
        <div className="flex flex-col items-center text-center">
          <span className="animate-pop grid h-20 w-20 place-items-center rounded-full bg-leaf text-white">
            <Check size={36} strokeWidth={2.25} />
          </span>
          <h1 className="mt-6 text-[28px] font-normal tracking-tight">{c.cat === 'charity' ? '捐赠成功' : '兑换成功'}</h1>
          <p className="mt-2 text-[14px] text-ink-2">
            已使用 {n(c.cost)} 积分 · 剩余 <span className="tnum text-ink">{n(sum.balance)}</span> 积分
          </p>
        </div>
        <div className="mt-8">
          <CouponCard c={c} />
        </div>
        <Card className="mt-4 p-5 text-center">
          <div className="text-[12px] text-ink-3">{c.cat === 'charity' ? '证书编号' : '兑换码'}</div>
          <div className="num mt-1 text-[22px]">{c.code}</div>
          <div className="mt-1 text-[12px] text-ink-3">订单号 {c.orderId}</div>
        </Card>
      </Scroll>
      <Footer>
        <Btn to={`/coupons/${c.id}`} replace>
          {c.cat === 'charity' ? '查看捐赠证书' : '查看优惠券'}
        </Btn>
        <Btn variant="ghost" size="md" className="mt-2" to="/rewards" replace>
          继续逛逛
        </Btn>
      </Footer>
    </Page>
  )
}

export function Coupons() {
  const coupons = useStore((s) => s.coupons)
  const [tab, setTab] = useState<Coupon['status']>('unused')
  const list = coupons.filter((c) => couponStatus(c) === tab)
  const count = (s: Coupon['status']) => coupons.filter((c) => couponStatus(c) === s).length
  return (
    <Page>
      <TopBar title="我的优惠券" />
      <div className="shrink-0 px-5 pb-4">
        <Segmented
          items={[
            { id: 'unused', label: `未使用 ${count('unused')}` },
            { id: 'used', label: `已使用 ${count('used')}` },
            { id: 'expired', label: `已过期 ${count('expired')}` },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <Scroll className="px-5 pb-6">
        {list.length === 0 ? (
          <Empty icon={<Ticket size={26} strokeWidth={1.5} />} title={tab === 'unused' ? '还没有可用的优惠券' : '这里是空的'} hint={tab === 'unused' ? '用积分兑换的券会出现在这里。' : undefined} action={tab === 'unused' ? <Btn size="sm" to="/rewards">去积分商城</Btn> : undefined} />
        ) : (
          <div className="space-y-3">
            {list.map((c) => (
              <CouponCard key={c.id} c={c} to={`/coupons/${c.id}`} />
            ))}
          </div>
        )}
      </Scroll>
    </Page>
  )
}

export function CouponDetail() {
  const { cid } = useParams()
  const c = useStore((s) => s.coupons.find((x) => x.id === cid))
  const markUsed = useStore((s) => s.useCoupon)
  if (!c) return <Navigate to="/coupons" replace />
  const st = couponStatus(c)
  const r = rewardById(c.rewardId)
  const charity = c.cat === 'charity'
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(c.code)
      toast('已复制兑换码')
    } catch {
      toast(`兑换码：${c.code}`)
    }
  }
  return (
    <Page>
      <TopBar title={charity ? '捐赠证书' : '优惠券详情'} backTo="/coupons" />
      <Scroll className="px-5 pb-4">
        <Card className="overflow-hidden">
          <div className="p-5">
            <div className="flex items-center justify-between">
              <Pill tone={st === 'unused' ? 'leaf' : 'gray'}>{charity ? '已捐赠' : st === 'unused' ? '未使用' : st === 'used' ? '已使用' : '已过期'}</Pill>
              <DemoTag>{charity ? '演示公益项目' : '演示券，不可真实核销'}</DemoTag>
            </div>
            <h1 className="mt-4 text-[22px] leading-7 font-normal">{c.title}</h1>
            <div className="mt-1 text-[13px] text-ink-3">{c.merchant}</div>
          </div>
          <div className="relative border-t border-dashed border-line p-5">
            <span className="absolute -top-3 -left-3 h-6 w-6 rounded-full bg-paper" />
            <span className="absolute -top-3 -right-3 h-6 w-6 rounded-full bg-paper" />
            <div className={cx('mx-auto w-fit rounded-2xl border border-line p-3', st !== 'unused' && !charity && 'opacity-30')}>
              <QRCodeSVG value={`repack-demo:${c.code}`} size={168} fgColor="#112b4a" bgColor="#ffffff" level="M" />
            </div>
            <button type="button" onClick={copy} className="mx-auto mt-4 flex items-center gap-2 text-[18px]">
              <span className="num">{c.code}</span>
              <Copy size={16} strokeWidth={1.6} className="text-ink-3" />
            </button>
          </div>
        </Card>

        <Card className="mt-4 p-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-5">
            <Field label={charity ? '捐赠时间' : '兑换时间'}>{dateTime(c.redeemedAt)}</Field>
            <Field label="有效期至">{c.expiresAt ? date(c.expiresAt) : '长期有效'}</Field>
            <Field label="使用积分">{n(c.cost)}</Field>
            <Field label="订单号">{c.orderId}</Field>
          </div>
        </Card>

        {r && (
          <section className="mt-6 px-1">
            <h2 className="text-[15px] font-medium">使用规则</h2>
            <ul className="mt-2 space-y-2">
              {r.terms.map((t) => (
                <li key={t} className="flex gap-2 text-[14px] leading-6 text-ink-2">
                  <span className="mt-[11px] h-1 w-1 shrink-0 rounded-full bg-ink-3" />
                  {t}
                </li>
              ))}
            </ul>
          </section>
        )}
      </Scroll>
      {st === 'unused' && !charity && (
        <Footer>
          <Btn variant="secondary" onClick={() => { markUsed(c.id); toast('已标记为已使用') }}>
            标记为已使用（演示）
          </Btn>
        </Footer>
      )}
    </Page>
  )
}

const SOURCE_LABEL: Record<LedgerEntry['source'], string> = { return: '归还', ontime: '按时奖励', streak: '连续奖励', tier: '等级加成', task: '任务', invite: '邀请', welcome: '欢迎', redeem: '兑换' }

export function PointsLedger() {
  const ledger = useStore((s) => s.ledger)
  const sum = useSummary()
  const deposit = useDepositSummary()
  const [tab, setTab] = useState<'all' | 'earn' | 'spend'>('all')
  const groups = useMemo(() => {
    const list = [...ledger].filter((e) => (tab === 'all' ? true : tab === 'earn' ? e.points > 0 : e.points < 0)).sort((a, b) => b.at - a.at || b.id.localeCompare(a.id))
    const m = new Map<string, LedgerEntry[]>()
    for (const e of list) {
      const k = monthLabel(e.at)
      m.set(k, [...(m.get(k) ?? []), e])
    }
    return [...m.entries()]
  }, [ledger, tab])

  return (
    <Page>
      <TopBar title="积分明细" right={<IconBtn label="积分规则" to="/rules"><Info size={19} strokeWidth={1.6} /></IconBtn>} />
      <Scroll className="px-5 pb-6">
        <Card tone="forest" className="p-5">
          <div className="text-[13px] text-on-forest-2">当前积分</div>
          <div className="num mt-2 text-[44px] leading-none">{n(sum.balance)}</div>
          <div className="mt-5 grid grid-cols-2 gap-4 border-t border-forest-3 pt-4">
            <Field tone="dark" label="累计获得">
              <span className="tnum">+{n(sum.earned)}</span>
            </Field>
            <Field tone="dark" label="累计使用">
              <span className="tnum">−{n(sum.spent)}</span>
            </Field>
          </div>
        </Card>
        <p className="mt-3 px-1 text-[12px] leading-5 text-ink-3">余额 = 全部流水之和。每条流水有唯一业务编号，同一笔不会重复入账。</p>

        <Link to="/deposit" className="mt-3 flex items-center gap-3 rounded-inner border border-line bg-card p-4">
          <WalletCards size={19} strokeWidth={1.6} className="text-forest" />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium">押金不计入积分余额</span>
            <span className="mt-0.5 block text-[12px] text-ink-3">{deposit.pendingRefund ? `¥${deposit.pendingRefund} 退款处理中` : deposit.frozen ? `¥${deposit.frozen} 押金冻结中` : '当前没有待处理押金'}</span>
          </span>
          <ChevronRight size={17} className="text-ink-3" />
        </Link>

        <div className="mt-4">
          <Segmented
            items={[
              { id: 'all', label: '全部' },
              { id: 'earn', label: '获取' },
              { id: 'spend', label: '使用' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {groups.length === 0 && <Empty icon={<History size={26} strokeWidth={1.5} />} title="暂无记录" />}
        {groups.map(([month, list]) => (
          <section key={month} className="mt-5">
            <h2 className="mb-2 px-1 text-[13px] text-ink-3">{month}</h2>
            <Card className="divide-y divide-line px-4">
              {list.map((e) => (
                <div key={e.id} className="flex items-center gap-3 py-3.5">
                  <Thumb size={40} tone={e.points > 0 ? 'leaf' : 'mist'}>
                    {e.points > 0 ? <ArrowDownLeft size={18} strokeWidth={1.75} /> : <ArrowUpRight size={18} strokeWidth={1.75} />}
                  </Thumb>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px]">{e.title}</div>
                    <div className="mt-0.5 truncate text-[12px] text-ink-3">
                      {SOURCE_LABEL[e.source]} · {dateTime(e.at)} · {e.id}
                    </div>
                  </div>
                  <span className={cx('tnum shrink-0 text-[16px]', e.points > 0 ? 'text-forest' : 'text-ink')}>
                    {e.points > 0 ? '+' : '−'}
                    {n(Math.abs(e.points))}
                  </span>
                </div>
              ))}
            </Card>
          </section>
        ))}
      </Scroll>
    </Page>
  )
}

export function Tiers() {
  const sum = useSummary()
  return (
    <Page>
      <TopBar title="会员等级" />
      <Scroll className="px-5 pb-6">
        <p className="px-1 text-[14px] leading-6 text-ink-2">等级按累计归还件数计算，不看积分余额，所以兑换商品不会降级。</p>
        <div className="mt-4 space-y-3">
          {TIERS.map((t, i) => {
            const current = t.id === sum.tier.id
            const reached = sum.impact.count >= t.min
            const next = TIERS[i + 1]
            return (
              <Card key={t.id} tone={current ? 'forest' : 'card'} className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className={cx('text-[12px]', current ? 'text-on-forest-2' : 'text-ink-3')}>{t.zh}</div>
                    <div className="mt-1 text-[22px] font-normal">{t.name}</div>
                  </div>
                  {current ? <Pill tone="dark">当前等级</Pill> : reached ? <Pill tone="leaf">已达成</Pill> : <Pill tone="gray"><Lock size={12} /> 未解锁</Pill>}
                </div>
                <div className={cx('mt-2 text-[13px]', current ? 'text-on-forest-2' : 'text-ink-2')}>{t.min === 0 ? '注册即可获得' : `累计归还满 ${t.min} 件`}</div>
                {current && next && (
                  <div className="mt-4">
                    <Meter value={sum.impact.count - t.min} max={next.min - t.min} dark />
                    <div className="mt-2 text-[12px] text-on-forest-2">
                      已归还 {sum.impact.count} 件 · 再归还 {next.min - sum.impact.count} 件升级
                    </div>
                  </div>
                )}
                <ul className={cx('mt-4 space-y-2 border-t pt-4', current ? 'border-forest-3' : 'border-line')}>
                  {t.perks.map((p) => (
                    <li key={p} className="flex items-center gap-2 text-[14px]">
                      <Check size={15} strokeWidth={2} className={current ? 'text-sprout' : 'text-leaf'} /> {p}
                    </li>
                  ))}
                </ul>
              </Card>
            )
          })}
        </div>
      </Scroll>
    </Page>
  )
}

export function Rules() {
  const rows = [
    ['基础归还', `循环袋 +${POINTS.base.bag}`, '系统核验通过、包装状态变为「归还成功」时发放'],
    ['按时归还', `+${POINTS.onTime}`, `签收后 ${POINTS.onTimeDays} 天内完成归还`],
    ['连续归还', POINTS.streak.map((s) => `连续 ${s.weeks} 周 +${s.points}`).join('，'), '每周至少归还 1 件；每个节点在一段连续记录中只发一次'],
    ['等级加成', TIERS.filter((t) => t.bonus).map((t) => `${t.name} +${t.bonus}`).join('，'), '每次归还随基础积分发放'],
    ['环保任务', '+20 至 +80', '达成后手动领取，每期一次'],
    ['邀请好友', `双方各 +${POINTS.invite}`, '好友完成首次归还后发放'],
  ]
  return (
    <Page>
      <TopBar title="积分规则" />
      <Scroll className="px-5 pb-6">
        <Card className="divide-y divide-line px-5">
          {rows.map(([name, pts, cond]) => (
            <div key={name} className="py-4">
              <div className="text-[15px] font-medium">{name}</div>
              <div className="mt-1 text-[14px] text-forest">{pts}</div>
              <p className="mt-1 text-[13px] leading-5 text-ink-3">{cond}</p>
            </div>
          ))}
        </Card>

        <h2 className="mt-7 px-1 text-[15px] font-medium">三条保证</h2>
        <Card className="mt-3 space-y-4 p-5 text-[14px] leading-6 text-ink-2">
          <p><span className="font-medium text-ink">不重复发放。</span>每件包装的每一轮循环只结算一次；重复扫码、重复确认都不会再次入账。</p>
          <p><span className="font-medium text-ink">不重复兑换。</span>每次进入兑换确认页生成一个请求编号，同一请求只会成功一次。</p>
          <p><span className="font-medium text-ink">余额不为负。</span>余额由全部流水求和得出；兑换前同时校验余额和库存，不足即拒绝。</p>
        </Card>

        <h2 className="mt-7 px-1 text-[15px] font-medium">其他说明</h2>
        <Card className="mt-3 space-y-3 p-5 text-[14px] leading-6 text-ink-2">
          <p>扫描包装二维码只用于识别，不发放积分。</p>
          <p>核验未通过时包装恢复为「待归还」，可重新归还或提交申诉。</p>
          <p>正式产品中积分设 12 个月有效期；原型不模拟过期。</p>
          <p>原型阶段所有积分、商品与商家均为模拟数据，不涉及真实结算。</p>
        </Card>
      </Scroll>
    </Page>
  )
}
