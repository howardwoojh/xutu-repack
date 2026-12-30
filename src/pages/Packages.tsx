import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { CalendarClock, Check, ChevronRight, CircleAlert, ImagePlus, MessageSquareWarning, MoreVertical, Navigation, Package, QrCode, RefreshCw, ShieldCheck, WalletCards } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { Art3D, LogoMark, PkgArt, Street3D } from '../components/art'
import { PkgThumb } from '../components/bits'
import { STATION_ART } from '../components/MapCanvas'
import { Btn, Card, Chips, cx, DemoTag, Empty, Field, Footer, IconBtn, Meter, Page, Pill, PkgPill, Scroll, Sheet, Steps, toast, TopBar } from '../components/ui'
import { stationById } from '../data/stations'
import { date, dateTime } from '../lib/format'
import { deadlineStage, depositModeLabel, depositStatusLabel, effectiveDepositStatus } from '../lib/deposit'
import { useStore } from '../store/useStore'
import { cycleId, DESIGN_LIFE, PKG_STATUS, pkgTypeName, statusIndex, statusMeta, type Pkg } from '../store/types'

type Filter = 'all' | 'todo' | 'active' | 'done'
const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'todo', label: '待归还' },
  { id: 'active', label: '进行中' },
  { id: 'done', label: '已完成' },
]
const inFilter = (p: Pkg, f: Filter) =>
  f === 'all' ? true : f === 'todo' ? p.status === 'pending' || p.status === 'delivered' : f === 'active' ? p.status === 'shipped' || p.status === 'returning' : ['returned', 'cleaning', 'ready'].includes(p.status)

function subline(p: Pkg) {
  const last = p.events[p.events.length - 1]
  if (p.status === 'pending' || p.status === 'delivered') return deadlineStage(p).label
  return `${statusMeta(p.status).desc} · ${date(last.at)}`
}

export function Packages() {
  const packages = useStore((s) => s.packages)
  const [f, setF] = useState<Filter>('all')
  const order = [2, 1, 3, 0, 4, 5, 6] // pending first, then delivered, returning, shipped…
  const list = packages.filter((p) => inFilter(p, f)).sort((a, b) => order.indexOf(statusIndex(a.status)) - order.indexOf(statusIndex(b.status)))
  return (
    <Page>
      <TopBar title="我的包装" backTo="/profile" />
      <div className="shrink-0 pb-3">
        <Chips items={FILTERS.map((x) => ({ ...x, label: `${x.label} ${packages.filter((p) => inFilter(p, x.id)).length}` }))} value={f} onChange={setF} className="px-5" />
      </div>
      <Scroll className="px-5 pb-6">
        {list.length === 0 ? (
          <Empty icon={<Package size={26} strokeWidth={1.5} />} title="这里没有包装" hint="在支持循环包装的商家下单后，包装会出现在这里。" />
        ) : (
          <div className="space-y-3">
            {list.map((p) => (
              <Card key={p.id} className="p-4">
                <Link to={`/packages/${p.id}`} className="flex items-start gap-3">
                  <PkgThumb type={p.type} />
                  <div className="min-w-0 flex-1">
                    <div className="num truncate text-[19px] leading-6">{p.id}</div>
                    <div className="truncate text-[13px] text-ink-3">
                      {pkgTypeName(p.type)} {p.size} · {p.merchant} · {p.depositMode === 'credit_free' ? '免押' : `押金 ¥${p.depositAmount}`}
                    </div>
                  </div>
                  <PkgPill status={p.status} />
                </Link>
                <div className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3">
                  <span className="min-w-0 truncate text-[12px] text-ink-2">{subline(p)}</span>
                  {p.status === 'pending' ? (
                    <Btn size="sm" to={`/scan/${p.id}/info`}>
                      去归还
                    </Btn>
                  ) : (
                    <Link to={`/packages/${p.id}`} className="flex shrink-0 items-center text-[13px] text-ink-2">
                      详情 <ChevronRight size={16} />
                    </Link>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </Scroll>
    </Page>
  )
}

export function PackageDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const pkg = useStore((s) => s.packages.find((p) => p.id === id))
  const returns = useStore((s) => s.returns)
  const appeals = useStore((s) => s.appeals)
  const startReturn = useStore((s) => s.startReturn)
  const verify = useStore((s) => s.verifyReturn)
  const [qr, setQr] = useState(false)

  if (!pkg)
    return (
      <Page>
        <TopBar title="包装详情" />
        <Empty icon={<CircleAlert size={26} strokeWidth={1.5} />} title="没有找到这件包装" />
      </Page>
    )

  const cur = statusIndex(pkg.status)
  const rec = returns.find((r) => r.id === cycleId(pkg))
  const station = stationById(pkg.stationId)
  const myAppeals = appeals.filter((a) => a.pkgId === pkg.id)
  const eventOf = (s: Pkg['status']) => [...pkg.events].reverse().find((e) => e.status === s)
  const rejected = pkg.events.filter((e) => e.note?.startsWith('核验未通过'))
  const deadline = deadlineStage(pkg)

  const refresh = () => {
    const res = verify(pkg.id)
    if (res.ok) nav(`/scan/${pkg.id}/success`)
    else toast(res.reason === 'rejected' ? '核验未通过，包装已恢复为待归还' : '暂无新的核验结果')
  }

  return (
    <Page>
      <TopBar
        title="包装详情"
        right={
          <IconBtn label="查看包装二维码" onClick={() => setQr(true)}>
            <QrCode size={19} strokeWidth={1.6} />
          </IconBtn>
        }
      />
      <Scroll className="space-y-4 px-5 pb-4">
        <Card className="relative overflow-hidden p-5">
          <div className="text-[12px] text-ink-3">包装编号</div>
          <div className="num mt-1 text-[28px] leading-8">{pkg.id}</div>
          <div className="mt-3 flex items-center gap-2">
            <PkgPill status={pkg.status} />
            <span className="text-[12px] text-ink-3">{statusMeta(pkg.status).en}</span>
          </div>
          <PkgArt type={pkg.type} size={124} className="pointer-events-none absolute -top-2 -right-4" />
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-5">
            <Field label="包装类型">
              {pkgTypeName(pkg.type)} · {pkg.size} 号
            </Field>
            <Field label="来源商家">{pkg.merchant}</Field>
            <Field label="当前循环">第 {pkg.cycle} 次</Field>
            <Field label="设计寿命">{DESIGN_LIFE[pkg.type]} 次（演示）</Field>
          </div>
          <div className="mt-5">
            <Meter value={pkg.cycle} max={DESIGN_LIFE[pkg.type]} />
          </div>
          <Link to={`/packages/${pkg.id}/tracking`} className="mt-5 flex items-center gap-2 border-t border-line pt-4 text-[14px] font-medium text-forest">
            <Navigation size={17} strokeWidth={1.75} />
            <span className="flex-1">查看包装位置与流转</span>
            <ChevronRight size={17} strokeWidth={1.75} />
          </Link>
        </Card>

        {rejected.length > 0 && pkg.status === 'pending' && (
          <div className="flex gap-3 rounded-card bg-clay-soft p-4 text-clay-ink" role="alert">
            <CircleAlert size={19} strokeWidth={1.75} className="mt-0.5 shrink-0" />
            <div className="text-[13px] leading-5">
              <div className="font-medium">上次归还核验未通过</div>
              网点没有登记到这件包装，未发放积分。可以重新归还，或提交申诉。
            </div>
          </div>
        )}

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">本轮订单与保障</h2>
          <Card className="p-5">
            <div className="grid grid-cols-2 gap-x-4 gap-y-5">
              <Field label="订单编号">{pkg.orderId}</Field>
              <Field label="积分状态">{pkg.pointsStatus === 'issued' ? '已发放' : '核验后发放'}</Field>
              <Field label="保障方式">{depositModeLabel(pkg.depositMode)}</Field>
              <Field label="押金状态">{depositStatusLabel[effectiveDepositStatus(pkg)]}</Field>
              <Field label={deadline.stage === 'completed' ? '原归还截止日' : '归还截止日'}>{pkg.returnDueAt ? date(pkg.returnDueAt) : '签收后生成'}</Field>
              <Field label={deadline.stage === 'completed' ? '原宽限期至' : '宽限期至'}>{pkg.graceUntil ? date(pkg.graceUntil) : '—'}</Field>
            </div>
            <div className={cx('mt-5 flex gap-3 rounded-inner p-4', deadline.stage === 'manual_review' ? 'bg-clay-soft text-clay-ink' : deadline.stage === 'grace' || deadline.stage === 'due_today' || deadline.stage === 'due_soon' ? 'bg-amber-soft text-amber-ink' : 'bg-leaf-soft text-forest')}>
              <CalendarClock size={19} strokeWidth={1.75} className="mt-0.5 shrink-0" />
              <div className="text-[13px] leading-5"><div className="font-medium">{deadline.label}</div>{deadline.detail}</div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-line pt-4">
              <Link to="/deposit" className="flex min-h-11 items-center gap-2 text-[13px] text-forest"><WalletCards size={16} /> 押金记录</Link>
              <Link to="/credit" className="flex min-h-11 items-center justify-end gap-2 text-[13px] text-forest"><ShieldCheck size={16} /> 免押依据</Link>
            </div>
          </Card>
        </section>

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">生命周期</h2>
          <Card className="p-5">
            <ol>
              {PKG_STATUS.map((s, i) => {
                const done = i < cur
                const active = i === cur
                const ev = i <= cur ? eventOf(s.id) : undefined
                return (
                  <li key={s.id} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={cx(
                          'grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px]',
                          done && 'border-leaf bg-leaf text-white',
                          active && 'border-forest bg-forest text-white',
                          !done && !active && 'border-line',
                        )}
                      >
                        {done ? <Check size={13} strokeWidth={3} /> : active ? <span className="h-1.5 w-1.5 rounded-full bg-white" /> : null}
                      </span>
                      {i < PKG_STATUS.length - 1 && <span className={cx('my-1 w-0 flex-1 border-l-2 border-dotted', i < cur ? 'border-leaf' : 'border-line')} />}
                    </div>
                    <div className={cx('min-w-0 flex-1', i < PKG_STATUS.length - 1 ? 'pb-5' : '')}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className={cx('text-[15px]', active && 'font-medium', !done && !active && 'text-ink-3')}>
                          {s.zh} <span className="text-[12px] text-ink-3">{s.en}</span>
                        </span>
                        {ev && <span className="tnum shrink-0 text-[12px] text-ink-3">{dateTime(ev.at)}</span>}
                      </div>
                      {(active || ev?.note) && <div className="mt-0.5 text-[13px] leading-5 text-ink-2">{ev?.note ?? s.desc}</div>}
                    </div>
                  </li>
                )
              })}
            </ol>
          </Card>
        </section>

        {(rec || station) && (
          <section>
            <h2 className="mb-3 px-1 text-[17px] font-medium">本轮归还</h2>
            <Card className="p-5">
              <div className="grid grid-cols-2 gap-x-4 gap-y-5">
                <Field label="归还网点" className="col-span-2">
                  {station?.name ?? rec?.stationName}
                </Field>
                <Field label="归还时间">{rec ? dateTime(rec.at) : '核验中'}</Field>
                <Field label="积分">{rec ? `+${rec.points}` : '核验通过后发放'}</Field>
                <Field label="押金 / 免押" className="col-span-2">{depositStatusLabel[effectiveDepositStatus(pkg)]}{pkg.depositMode === 'paid' ? ` · ¥${pkg.depositAmount}` : ''}</Field>
              </div>
              {rec && (
                <ul className="mt-5 space-y-2 border-t border-line pt-4">
                  {rec.breakdown.map((b) => (
                    <li key={b.label} className="flex justify-between text-[13px]">
                      <span className="text-ink-2">{b.label}</span>
                      <span className="tnum">+{b.points}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </section>
        )}

        <section>
          <h2 className="mb-3 flex items-center gap-2 px-1 text-[17px] font-medium">
            使用历史 <DemoTag />
          </h2>
          <Card className="divide-y divide-line px-5">
            {pkg.past.length === 0 && <p className="py-4 text-[13px] text-ink-3">这是它的第一次循环。</p>}
            {pkg.past.map((h) => (
              <div key={h.cycle} className="flex items-center justify-between py-3.5 text-[14px]">
                <span>第 {h.cycle} 次循环</span>
                <span className="text-[13px] text-ink-3">{date(h.returnedAt)} 归还</span>
              </div>
            ))}
          </Card>
        </section>

        {myAppeals.length > 0 && (
          <section>
            <h2 className="mb-3 px-1 text-[17px] font-medium">申诉记录</h2>
            <div className="space-y-3">
              {myAppeals.map((a) => (
                <Card key={a.id} className="p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] font-medium">{a.reason}</span>
                    <Pill tone="amber">已提交</Pill>
                  </div>
                  <div className="mt-1 text-[12px] text-ink-3">
                    工单 {a.id} · {dateTime(a.at)}
                  </div>
                  <div className="mt-4">
                    <Steps total={3} current={1} labels={['已提交', '审核中', '已处理']} />
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}

        {['pending', 'returning', 'returned'].includes(pkg.status) && (
          <Link to={`/packages/${pkg.id}/appeal`} className="flex items-center justify-center gap-2 py-2 text-[13px] text-ink-2">
            <MessageSquareWarning size={16} strokeWidth={1.6} /> 归还遇到问题？提交申诉
          </Link>
        )}
      </Scroll>

      {pkg.status === 'pending' && (
        <Footer className="border-t border-line bg-card">
          <Btn to={`/scan/${pkg.id}/info`}>去归还</Btn>
        </Footer>
      )}
      {pkg.status === 'delivered' && (
        <Footer className="border-t border-line bg-card">
          <Btn
            onClick={() => {
              startReturn(pkg.id)
              nav(`/scan/${pkg.id}/info`)
            }}
          >
            我已取出商品，开始归还
          </Btn>
        </Footer>
      )}
      {pkg.status === 'returning' && (
        <Footer className="border-t border-line bg-card">
          <Btn variant="secondary" onClick={refresh}>
            <RefreshCw size={17} strokeWidth={1.75} /> 刷新核验结果
          </Btn>
        </Footer>
      )}

      <Sheet open={qr} onClose={() => setQr(false)}>
        <div className="text-center">
          <h2 className="text-[20px] font-medium">包装二维码</h2>
          <p className="mt-1 text-[13px] text-ink-3">与包装内侧印刷的二维码一致</p>
          <div className="mx-auto mt-5 w-fit rounded-2xl border border-line p-4">
            <QRCodeSVG value={`repack-demo:${pkg.id}`} size={196} fgColor="#112b4a" level="M" />
          </div>
          <div className="num mt-4 text-[20px]">{pkg.id}</div>
          <DemoTag className="mt-3">演示编码</DemoTag>
        </div>
      </Sheet>
    </Page>
  )
}

const TRACK_STEP: Record<Pkg['status'], number> = {
  shipped: 0,
  delivered: 1,
  pending: 1,
  returning: 2,
  returned: 3,
  cleaning: 3,
  ready: 4,
}

export function PackageTracking() {
  const { id } = useParams()
  const pkg = useStore((s) => s.packages.find((p) => p.id === id))

  if (!pkg)
    return (
      <Page>
        <TopBar title="包装追踪" />
        <Empty icon={<CircleAlert size={26} strokeWidth={1.5} />} title="没有找到这件包装" />
      </Page>
    )

  const target = stationById(pkg.stationId) ?? stationById('s01')!
  const first = pkg.events[0]
  // 街景里循环袋立在哪：还没交到网点时在家门口，交付之后在网点门口
  const bagAt = pkg.status === 'shipped' || pkg.status === 'delivered' || pkg.status === 'pending' ? 'home' : 'station'
  const handler =
    pkg.status === 'shipped'
      ? pkg.merchant
      : pkg.status === 'delivered' || pkg.status === 'pending'
        ? '由你持有'
        : pkg.status === 'returning'
          ? '网点核验中'
          : pkg.status === 'returned'
            ? '续途转运中'
            : pkg.status === 'cleaning'
              ? '清洁检修中心'
              : '循环包装仓'
  const nextNode =
    pkg.status === 'shipped'
      ? '用户签收'
      : pkg.status === 'delivered' || pkg.status === 'pending'
        ? '送到回收网点'
        : pkg.status === 'returning'
          ? '系统核验通过'
          : pkg.status === 'returned'
            ? '清洁与检修'
            : pkg.status === 'cleaning'
              ? '等待再次使用'
              : '等待再次发货'

  return (
    <Page className="overflow-hidden">
      {/* 整幅 3D 街景，和网点详情页同一套建模：路线从家画到这个网点，循环袋立在它当前的位置。是示意图，不是真实街道 */}
      <div className="relative min-h-[200px] flex-1 bg-mist">
        <Street3D name={STATION_ART[target.type]} track={bagAt} className="absolute inset-0" />
        <DemoTag className="absolute bottom-10 left-3 bg-card/90">演示街景 · 非真实街道</DemoTag>
        <div className="absolute inset-x-0 top-0">
          <TopBar
            title="包装追踪"
            backTo={`/packages/${pkg.id}`}
            right={
              <IconBtn label="包装详情" to={`/packages/${pkg.id}`}>
                <MoreVertical size={19} strokeWidth={1.75} />
              </IconBtn>
            }
          />
        </div>
      </div>

      {/* 信息面板是白色浅色系（用户要求），和网点详情页一致 */}
      <div className="relative z-10 -mt-7 shrink-0 rounded-t-[30px] bg-card px-5 pt-3 pb-5 shadow-float">
        <div className="mx-auto h-1 w-10 rounded-full bg-line" />

        <div className="mt-5 flex items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12px] text-ink-3">
              包装编号
              <DemoTag>模拟路线</DemoTag>
            </div>
            <div className="num mt-1 truncate text-[28px] leading-8">{pkg.id}</div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span className="text-[12px] text-ink-3">状态</span>
            <PkgPill status={pkg.status} />
          </div>
        </div>

        <div className="mt-5">
          <Steps total={4} current={TRACK_STEP[pkg.status]} />
        </div>

        {/* 起点和终点：从哪个商家发出，还到哪个网点 */}
        <div className="mt-4 flex justify-between gap-4">
          <div className="min-w-0">
            <div className="tnum text-[12px] text-ink-3">发出 · {date(first.at)}</div>
            <div className="mt-1 truncate text-[15px]">{pkg.merchant}</div>
          </div>
          <div className="min-w-0 text-right">
            <div className="tnum text-[12px] text-ink-3">归还期限 · {pkg.returnDueAt ? date(pkg.returnDueAt) : '签收后生成'}</div>
            <div className="mt-1 truncate text-[15px]">{target.name}</div>
          </div>
        </div>

        <div className="relative mt-5 min-h-[150px] border-t border-line pt-5 pr-[124px]">
          <div className="grid grid-cols-2 gap-x-3 gap-y-5">
            <Field label="当前处理方">{handler}</Field>
            <Field label="下一节点">{nextNode}</Field>
            <Field label="包装规格">{pkgTypeName(pkg.type)} · {pkg.size} 号</Field>
            <Field label="循环次数">第 {pkg.cycle} 次</Field>
          </div>
          {/* 用户的包装设计只有这一款翻盖循环袋，这里统一显示它，不按袋 / 箱换图 */}
          <span className="pointer-events-none absolute right-0 bottom-0">
            <Art3D name="pack-track" size={140} />
          </span>
        </div>

        <div className="mt-4 flex items-center gap-3 rounded-[32px] bg-paper p-2">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-card shadow-card">
            <LogoMark size={28} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[15px]">续途循环服务</div>
            <div className="mt-0.5 text-[12px] leading-4 text-ink-2">{statusMeta(pkg.status).desc}</div>
          </div>
          <IconBtn label="查看网点" tone="forest" to={`/station/${target.id}`} className="h-12 w-12">
            <Navigation size={19} strokeWidth={1.75} />
          </IconBtn>
          <IconBtn label="包装详情" to={`/packages/${pkg.id}`} className="h-12 w-12">
            <Package size={19} strokeWidth={1.75} />
          </IconBtn>
        </div>
      </div>
    </Page>
  )
}

const REASONS = ['已在网点交付，但迟迟没有到账', '网点无法扫码、拒收或工作人员无法确认', '押金未退或退款状态异常', '包装遗失或在使用中损坏', '积分数额有误', '其他问题']

export function Appeal() {
  const { id } = useParams()
  const pkg = useStore((s) => s.packages.find((p) => p.id === id))
  const submit = useStore((s) => s.submitAppeal)
  const [reason, setReason] = useState(REASONS[0])
  const [detail, setDetail] = useState('')
  const [ticket, setTicket] = useState<string | null>(null)

  if (!pkg)
    return (
      <Page>
        <TopBar title="归还申诉" />
        <Empty icon={<CircleAlert size={26} strokeWidth={1.5} />} title="没有找到这件包装" />
      </Page>
    )

  if (ticket)
    return (
      <Page>
        <TopBar title="归还申诉" backTo={`/packages/${pkg.id}`} />
        <div className="flex flex-1 flex-col justify-center px-6">
          <span className="animate-pop grid h-16 w-16 place-items-center rounded-full bg-leaf text-white">
            <Check size={30} strokeWidth={2.25} />
          </span>
          <h1 className="mt-6 text-[26px] font-normal tracking-tight">申诉已提交</h1>
          <p className="mt-2 text-[14px] leading-6 text-ink-2">工单号 {ticket}。正式产品中客服会在 2 个工作日内核对网点记录并回复。</p>
          <Card className="mt-6 p-5">
            <Steps total={3} current={1} labels={['已提交', '审核中', '已处理']} />
          </Card>
          <DemoTag className="mt-4 w-fit">原型不会产生真实处理结果</DemoTag>
        </div>
        <Footer>
          <Btn to={`/packages/${pkg.id}`} replace>
            返回包装详情
          </Btn>
        </Footer>
      </Page>
    )

  return (
    <Page>
      <TopBar title="归还申诉" />
      <Scroll className="space-y-4 px-5 pb-4">
        <Card className="flex items-center gap-3 p-4">
          <PkgThumb type={pkg.type} />
          <div className="min-w-0 flex-1">
            <div className="tnum truncate text-[16px] font-medium">{pkg.id}</div>
            <div className="text-[13px] text-ink-3">
              {pkgTypeName(pkg.type)} · 第 {pkg.cycle} 次循环
            </div>
          </div>
          <PkgPill status={pkg.status} />
        </Card>

        <fieldset>
          <legend className="mb-3 px-1 text-[15px] font-medium">遇到了什么问题</legend>
          <Card className="divide-y divide-line px-5">
            {REASONS.map((r) => (
              <label key={r} className="flex cursor-pointer items-center gap-3 py-4 text-[15px]">
                <input type="radio" name="reason" className="sr-only" checked={reason === r} onChange={() => setReason(r)} />
                <span className={cx('grid h-5 w-5 shrink-0 place-items-center rounded-full border-[1.5px]', reason === r ? 'border-forest' : 'border-line')}>{reason === r && <span className="h-2.5 w-2.5 rounded-full bg-forest" />}</span>
                {r}
              </label>
            ))}
          </Card>
        </fieldset>

        <label className="block">
          <span className="mb-3 block px-1 text-[15px] font-medium">补充说明（选填）</span>
          <textarea
            value={detail}
            onChange={(e) => setDetail(e.target.value.slice(0, 200))}
            rows={4}
            placeholder="例如：几点在哪个网点交付、交给了谁"
            className="w-full resize-none rounded-card border border-line bg-card p-4 text-[15px] leading-6 outline-none placeholder:text-ink-3 focus:border-forest"
          />
          <span className="mt-1 block text-right text-[12px] text-ink-3">{detail.length} / 200</span>
        </label>

        <button type="button" onClick={() => toast('原型不支持上传照片')} className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-inner border border-dashed border-ink-3/50 text-[12px] text-ink-3">
          <ImagePlus size={22} strokeWidth={1.5} /> 添加照片
        </button>
      </Scroll>
      <Footer className="border-t border-line bg-card">
        <Btn onClick={() => setTicket(submit(pkg.id, reason, detail))}>提交申诉</Btn>
      </Footer>
    </Page>
  )
}
