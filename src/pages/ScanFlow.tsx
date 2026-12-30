import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowRight, Check, CircleAlert, FoldVertical, Flashlight, Keyboard, MapPin, Navigation, PackageOpen, QrCode, ScanLine, Scissors, ShieldCheck, UserRoundCheck, WalletCards, X } from 'lucide-react'
import { QRCodeSVG } from 'qrcode.react'
import { PkgArt } from '../components/art'
import { PkgThumb, StationCard, useDistance, useFlow } from '../components/bits'
import { MapCanvas } from '../components/MapCanvas'
import { Btn, Card, cx, DemoTag, Empty, Field, Footer, IconBtn, Meter, Page, Pill, PkgPill, Scroll, Sheet, Stat, Steps, Thumb, toast, TopBar } from '../components/ui'
import { STATUS_META, stationById, typeLabel } from '../data/stations'
import { date, dateTime, distance, kg, n, walkMin } from '../lib/format'
import { DAY, POINTS, settleReturn } from '../lib/rules'
import { deadlineStage, depositModeLabel, depositStatusLabel, effectiveDepositStatus } from '../lib/deposit'
import { useStore, useSummary } from '../store/useStore'
import { cycleId, DESIGN_LIFE, pkgTypeName, statusMeta, type Pkg } from '../store/types'
import { useMapStations } from './MapPages'

const FLOW = ['识别包装', '归还指引', '选择网点', '网点确认']

function FlowHead({ step }: { step: number }) {
  return (
    <div className="shrink-0 px-6 pb-4">
      <Steps total={4} current={step} labels={FLOW} />
    </div>
  )
}

function usePkg() {
  const { id } = useParams()
  return useStore((s) => s.packages.find((p) => p.id === id))
}

function Missing() {
  return (
    <Page>
      <TopBar title="扫码归还" backTo="/" />
      <Empty icon={<CircleAlert size={26} strokeWidth={1.5} />} title="没有找到这件包装" action={<Btn size="sm" to="/scan">重新扫码</Btn>} />
    </Page>
  )
}

/* ---------- S1 / S2 / S9: camera, result, errors ---------- */

type ScanResult =
  | { kind: 'ok'; pkg: Pkg }
  | { kind: 'delivered'; pkg: Pkg }
  | { kind: 'shipped' | 'returning' | 'done'; pkg: Pkg }
  | { kind: 'notmine' | 'invalid'; code: string }

const NOT_MINE = 'RP-B-999001'

function Viewfinder({ scanning, children, hint }: { scanning: boolean; children?: ReactNode; hint: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-8">
      <div className="relative h-[220px] w-[220px]">
        <div className="absolute inset-0 grid place-items-center overflow-hidden rounded-[28px] bg-white/[0.06]">{children}</div>
        {(['top-0 left-0 border-t-[3px] border-l-[3px] rounded-tl-[28px]', 'top-0 right-0 border-t-[3px] border-r-[3px] rounded-tr-[28px]', 'bottom-0 left-0 border-b-[3px] border-l-[3px] rounded-bl-[28px]', 'bottom-0 right-0 border-b-[3px] border-r-[3px] rounded-br-[28px]'] as const).map((c) => (
          <span key={c} className={cx('absolute h-10 w-10 border-sprout', c)} />
        ))}
        {scanning && <span className="animate-scan absolute inset-x-3 top-3 h-0.5 rounded-full bg-sprout shadow-[0_0_12px_2px_rgba(154,216,172,0.6)]" />}
      </div>
      <p className="mt-6 text-center text-[14px] text-white/80">{hint}</p>
      <DemoTag tone="dark" className="mt-3 border-white/25 text-white/60">
        演示模式 · 未调用摄像头
      </DemoTag>
    </div>
  )
}

export function ScanCamera() {
  const nav = useNavigate()
  const packages = useStore((s) => s.packages)
  const startReturn = useStore((s) => s.startReturn)
  const [torch, setTorch] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [result, setResult] = useState<ScanResult | null>(null)
  const [manual, setManual] = useState(false)
  const [code, setCode] = useState('')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const mine = packages.filter((p) => p.status === 'pending' || p.status === 'delivered')
  const returned = packages.find((p) => p.status === 'returned')

  const identify = (raw: string): ScanResult => {
    const c = raw.trim().toUpperCase()
    const pkg = packages.find((p) => p.id === c)
    if (!pkg) return { kind: c === NOT_MINE ? 'notmine' : 'invalid', code: c }
    if (pkg.status === 'pending') return { kind: 'ok', pkg }
    if (pkg.status === 'delivered') return { kind: 'delivered', pkg }
    if (pkg.status === 'shipped') return { kind: 'shipped', pkg }
    if (pkg.status === 'returning') return { kind: 'returning', pkg }
    return { kind: 'done', pkg }
  }

  const scan = (c: string) => {
    if (scanning) return
    setManual(false)
    setResult(null)
    setScanning(true)
    timer.current = setTimeout(() => {
      setScanning(false)
      setResult(identify(c))
    }, 1100)
  }

  const close = () => setResult(null)

  return (
    <Page tone="ink">
      <TopBar
        title="扫描包装码"
        tone="glass"
        backTo="/"
        right={
          <IconBtn label={torch ? '关闭手电筒' : '打开手电筒'} tone="glass" onClick={() => setTorch(!torch)} className={cx(torch && 'bg-sprout text-forest')}>
            <Flashlight size={19} strokeWidth={1.6} />
          </IconBtn>
        }
      />
      <Viewfinder scanning={scanning} hint={scanning ? '正在识别…' : '将包装内侧的二维码放入框内'}>
        {/* 取景框正中直接是一个二维码（演示用的码，不是真实包装码），用户点名要的；原来这里是循环袋模型 */}
        <span className={cx('grid place-items-center rounded-[20px] bg-card p-3.5 transition-opacity', torch ? 'opacity-100' : 'opacity-90')}>
          <QRCodeSVG value="repack-demo:scan" size={148} fgColor="#112b4a" bgColor="#ffffff" level="M" aria-hidden />
        </span>
      </Viewfinder>

      <div className="shrink-0 rounded-t-[28px] bg-card px-5 pt-5 pb-5 text-ink">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-medium">选择一个包装来模拟扫码</h2>
          <button type="button" className="flex items-center gap-1.5 text-[13px] text-ink-2" onClick={() => setManual(true)}>
            <Keyboard size={15} strokeWidth={1.6} /> 手动输入
          </button>
        </div>
        <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
          {mine.map((p) => (
            <button key={p.id} type="button" disabled={scanning} onClick={() => scan(p.id)} className="flex h-12 shrink-0 items-center gap-2 rounded-full border border-line pr-4 pl-1.5 text-[13px] disabled:opacity-50">
              <PkgThumb type={p.type} size={36} />
              <span className="tnum">{p.id}</span>
            </button>
          ))}
          {mine.length === 0 && <span className="py-3 text-[13px] text-ink-3">当前没有可归还的包装，可在「演示控制台」推进包装状态。</span>}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="py-1.5 text-[12px] text-ink-3">异常情况：</span>
          <button type="button" disabled={scanning} onClick={() => scan('XX-0000')} className="h-8 rounded-full bg-mist px-3 text-[12px] text-ink-2">
            无效二维码
          </button>
          {returned && (
            <button type="button" disabled={scanning} onClick={() => scan(returned.id)} className="h-8 rounded-full bg-mist px-3 text-[12px] text-ink-2">
              已归还的包装
            </button>
          )}
          <button type="button" disabled={scanning} onClick={() => scan(NOT_MINE)} className="h-8 rounded-full bg-mist px-3 text-[12px] text-ink-2">
            他人的包装
          </button>
        </div>
      </div>

      {/* manual entry */}
      <Sheet open={manual} onClose={() => setManual(false)}>
        <h2 className="text-[20px] font-medium">手动输入包装编号</h2>
        <p className="mt-2 text-[13px] text-ink-3">编号印在二维码下方，格式如 RP-B-240817。</p>
        <input
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder="RP-B-240817"
          aria-label="包装编号"
          className="tnum mt-5 h-14 w-full rounded-2xl border border-line bg-paper px-4 text-[18px] uppercase outline-none focus:border-forest"
        />
        <Btn className="mt-4" disabled={code.trim().length < 4} onClick={() => scan(code)}>
          识别
        </Btn>
      </Sheet>

      {/* result */}
      <Sheet open={!!result} onClose={close}>
        {result && (result.kind === 'ok' || result.kind === 'delivered') && (
          <>
            <h2 className="text-center text-[22px] font-normal">扫码结果</h2>
            <div className="relative mt-5 overflow-hidden rounded-card border border-line bg-paper p-4">
              <div className="flex items-start gap-3">
                <PkgThumb type={result.pkg.type} />
                <div className="min-w-0 flex-1">
                  <div className="num truncate text-[22px] leading-7">{result.pkg.id}</div>
                  <div className="truncate text-[13px] text-ink-3">{result.pkg.item}</div>
                </div>
                <PkgPill status={result.pkg.status} />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
                <Field label="签收时间">{result.pkg.deliveredAt ? date(result.pkg.deliveredAt) : '—'}</Field>
                <Field label="来源商家">{result.pkg.merchant}</Field>
                <Field label="包装类型">
                  {pkgTypeName(result.pkg.type)} · {result.pkg.size} 号
                </Field>
                <Field label="循环次数">第 {result.pkg.cycle} 次</Field>
              </div>
            </div>
            <p className="mt-4 flex items-start gap-2 text-[13px] leading-5 text-ink-2">
              <ShieldCheck size={16} strokeWidth={1.6} className="mt-0.5 shrink-0 text-leaf" />
              扫码只是识别包装，状态不会改变。到网点完成确认后才算归还。
            </p>
            <Btn
              className="mt-5"
              onClick={() => {
                if (result.kind === 'delivered') startReturn(result.pkg.id)
                nav(`/scan/${result.pkg.id}/info`)
              }}
            >
              {result.kind === 'delivered' ? '我已取出商品，开始归还' : '查看包装信息'}
            </Btn>
          </>
        )}
        {result && result.kind !== 'ok' && result.kind !== 'delivered' && <ScanError result={result} onRetry={close} />}
      </Sheet>
    </Page>
  )
}

function ScanError({ result, onRetry }: { result: Exclude<ScanResult, { kind: 'ok' | 'delivered' }>; onRetry: () => void }) {
  const copy = {
    invalid: { title: '无法识别这个二维码', body: `「${'code' in result ? result.code : ''}」不是续途循环包装的编码。请确认扫描的是包装内侧的二维码。` },
    notmine: { title: '这件包装不在你的名下', body: '该包装登记在其他用户的订单下。如果是你代为归还，请让对方在自己的账号中操作。' },
    shipped: { title: '包装还在配送途中', body: '签收后才能开始归还。' },
    returning: { title: '这件包装正在核验中', body: '你已在网点交付，系统核验通过后积分会自动到账，无需重复操作。' },
    done: { title: '这件包装已经归还', body: '本轮循环的积分已发放，重复扫码不会再次获得积分。' },
  }[result.kind]
  const pkg = 'pkg' in result ? result.pkg : null
  return (
    <>
      <Thumb tone="clay" size={56}>
        <X size={24} strokeWidth={1.75} />
      </Thumb>
      <h2 className="mt-4 text-[20px] font-medium">{copy.title}</h2>
      <p className="mt-2 text-[14px] leading-6 text-ink-2">{copy.body}</p>
      <div className="mt-6 space-y-3">
        {pkg && <Btn to={`/packages/${pkg.id}`}>查看这件包装</Btn>}
        <Btn variant={pkg ? 'secondary' : 'primary'} onClick={onRetry}>
          重新扫码
        </Btn>
        {result.kind === 'invalid' && (
          <Btn variant="ghost" size="md" to="/support">
            联系客服
          </Btn>
        )}
      </div>
    </>
  )
}

/* ---------- S3: package info ---------- */

export function PkgInfo() {
  const pkg = usePkg()
  const ledger = useStore((s) => s.ledger)
  const returns = useStore((s) => s.returns)
  // dry-run the real settlement so the estimate can never disagree with the payout
  const estimate = useMemo(() => {
    if (!pkg || pkg.deliveredAt == null) return null
    return settleReturn(ledger, returns, { cycleId: cycleId(pkg), pkgId: pkg.id, type: pkg.type, deliveredAt: pkg.deliveredAt, stationId: '-', stationName: '-', at: Date.now() }).record
  }, [pkg, ledger, returns])

  if (!pkg) return <Missing />
  if (pkg.status !== 'pending') return <Navigate to={`/packages/${pkg.id}`} replace />
  const due = pkg.returnDueAt ?? pkg.deliveredAt! + POINTS.onTimeDays * DAY
  const daysLeft = Math.ceil((due - Date.now()) / DAY)
  const deadline = deadlineStage(pkg)

  return (
    <Page>
      <TopBar title="包装信息" backTo="/scan" />
      <FlowHead step={0} />
      <Scroll className="px-5 pb-4">
        <Card className="relative overflow-hidden p-5">
          <div className="text-[12px] text-ink-3">包装编号</div>
          <div className="num mt-1 text-[28px] leading-8">{pkg.id}</div>
          <div className="mt-3">
            <PkgPill status={pkg.status} />
          </div>
          <PkgArt type={pkg.type} size={128} className="pointer-events-none absolute -top-2 -right-4" />
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-5">
            <Field label="包装类型">
              {pkgTypeName(pkg.type)} · {pkg.size} 号
            </Field>
            <Field label="来源商家">{pkg.merchant}</Field>
            <Field label="签收时间">{dateTime(pkg.deliveredAt!)}</Field>
            <Field label="使用状态">
              第 {pkg.cycle} 次 / 设计 {DESIGN_LIFE[pkg.type]} 次
            </Field>
            <Field label="订单编号">{pkg.orderId}</Field>
            <Field label="归还截止日">{date(due)}</Field>
          </div>
          <div className="mt-5">
            <Meter value={pkg.cycle} max={DESIGN_LIFE[pkg.type]} />
          </div>
        </Card>

        <Card className="mt-4 p-5">
          <div className="flex items-start gap-3">
            <Thumb tone="leaf"><ShieldCheck size={20} strokeWidth={1.7} /></Thumb>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium">{depositModeLabel(pkg.depositMode)}</div>
              <div className="mt-1 text-[13px] leading-5 text-ink-2">{depositStatusLabel[effectiveDepositStatus(pkg)]}{pkg.depositMode === 'paid' ? ` · ¥${pkg.depositAmount}` : ' · 本轮无需冻结资金'}</div>
            </div>
            <DemoTag>模拟机制</DemoTag>
          </div>
          <div className={cx('mt-4 rounded-inner p-3 text-[12px] leading-5', deadline.stage === 'grace' || deadline.stage === 'manual_review' ? 'bg-amber-soft text-amber-ink' : 'bg-mist text-ink-2')}>
            <span className="font-medium">{deadline.label}</span> · {deadline.detail}
          </div>
        </Card>

        {estimate && (
          <Card className="mt-4 p-5">
            <div className="flex items-center justify-between">
              <span className="text-[15px] font-medium">归还后预计获得</span>
              <span className="flex items-baseline gap-1">
                <span className="num text-[28px] leading-none">+{estimate.points}</span>
                <span className="text-[12px] text-ink-3">积分</span>
              </span>
            </div>
            <ul className="mt-4 space-y-3 border-t border-line pt-4">
              {estimate.breakdown.map((b) => (
                <li key={b.label} className="flex justify-between text-[14px]">
                  <span className="text-ink-2">{b.label}</span>
                  <span className="tnum">+{b.points}</span>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[12px] leading-5 text-ink-3">
              {daysLeft > 0 ? `还剩 ${daysLeft} 天可获得按时归还奖励。` : '已超过 7 天按时归还期，本次不含按时奖励。'}按今天归还估算，以网点确认时间为准。
            </p>
          </Card>
        )}
      </Scroll>
      <Footer>
        <Btn to={`/scan/${pkg.id}/guide`}>
          查看归还指引 <ArrowRight size={18} strokeWidth={1.75} />
        </Btn>
      </Footer>
    </Page>
  )
}

/* ---------- S4: guide ---------- */

const GUIDE = [
  { icon: PackageOpen, title: '取出商品，清空包装', body: '确认里面没有遗留物品和填充物。' },
  { icon: Scissors, title: '撕下快递面单', body: '保护个人信息。少量残胶不影响回收。' },
  { icon: FoldVertical, title: '沿折线折叠', body: '循环袋沿折线对折两次。' },
  { icon: MapPin, title: '送到网点并完成确认', body: '扫描网点二维码，或请工作人员确认收件。' },
]

export function Guide() {
  const pkg = usePkg()
  if (!pkg) return <Missing />
  return (
    <Page>
      <TopBar title="归还指引" />
      <FlowHead step={1} />
      <Scroll className="px-5 pb-4">
        <Card className="p-5">
          <ol className="space-y-6">
            {GUIDE.map((g, i) => (
              <li key={g.title} className="flex gap-4">
                <Thumb tone={i === GUIDE.length - 1 ? 'forest' : 'leaf'}>
                  <g.icon size={20} strokeWidth={1.6} />
                </Thumb>
                <div className="min-w-0 flex-1">
                  <div className="text-[12px] text-ink-3">第 {i + 1} 步</div>
                  <div className="mt-0.5 text-[16px] font-medium">{g.title}</div>
                  <div className="mt-1 text-[13px] leading-5 text-ink-2">{g.body}</div>
                </div>
              </li>
            ))}
          </ol>
        </Card>
        <div className="mt-4 flex gap-3 rounded-card bg-leaf-soft p-4 text-forest">
          <ShieldCheck size={20} strokeWidth={1.6} className="mt-0.5 shrink-0" />
          <p className="text-[13px] leading-5">
            <span className="font-medium">扫包装码不等于已归还。</span>
            只有到达网点并完成确认，系统核验通过后，包装才算归还成功，积分才会发放。
          </p>
        </div>
      </Scroll>
      <Footer>
        <Btn to={`/scan/${pkg.id}/station`}>
          选择回收网点 <ArrowRight size={18} strokeWidth={1.75} />
        </Btn>
      </Footer>
    </Page>
  )
}

/* ---------- S5: choose station ---------- */

export function ChooseStation() {
  const pkg = usePkg()
  const all = useMapStations()
  const dist = useDistance()
  const granted = useStore((s) => s.locationGranted)
  const preferred = useFlow((s) => s.preferredStation)

  const list = useMemo(() => {
    if (!pkg) return []
    return all
      .map((s) => {
        const reason = !s.accepts.includes(pkg.type) ? `该网点不接收${pkgTypeName(pkg.type)}` : s.status === 'full' ? '容量已满，暂时无法接收' : s.status === 'closed' ? (s.closedReason ?? '网点暂时关闭') : null
        return { s, reason, d: dist(s) }
      })
      .sort((a, b) => Number(!!a.reason) - Number(!!b.reason) || (a.d ?? 0) - (b.d ?? 0) || a.s.name.localeCompare(b.s.name, 'zh-CN'))
  }, [all, pkg, granted]) // eslint-disable-line react-hooks/exhaustive-deps

  const firstUsable = list.find((x) => !x.reason)?.s.id ?? null
  const preferredUsable = list.find((x) => x.s.id === preferred && !x.reason)?.s.id
  const [picked, setPicked] = useState<string | null>(null)
  const selectedId = picked ?? preferredUsable ?? firstUsable

  if (!pkg) return <Missing />
  if (pkg.status !== 'pending') return <Navigate to={`/packages/${pkg.id}`} replace />
  const selected = list.find((x) => x.s.id === selectedId)

  return (
    <Page>
      <TopBar title="选择回收网点" />
      <FlowHead step={2} />
      <div className="mx-5 h-40 shrink-0 overflow-hidden rounded-card">
        <MapCanvas
          stations={list.filter((x) => !x.reason).map((x) => x.s)}
          selectedId={selectedId}
          onSelect={setPicked}
          showUser={!!granted}
          routeTo={granted && selected ? selected.s : null}
          focus={selected ? { x: selected.s.x, y: selected.s.y } : undefined}
          zoom={0.5}
          controls={false}
          className="h-full"
        />
      </div>
      <Scroll className="px-5 pt-4 pb-4">
        <div className="mb-3 flex items-center gap-2 text-[13px] text-ink-3">
          {granted ? '按距离由近到远' : '未授权位置，按名称排序'} <DemoTag />
        </div>
        <div className="space-y-3">
          {list.map(({ s, reason }) => (
            <StationCard
              key={s.id}
              station={s}
              status={s.status}
              selected={s.id === selectedId}
              disabledReason={reason}
              onClick={() => setPicked(s.id)}
              trailing={
                <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border-[1.5px]', s.id === selectedId ? 'border-forest bg-forest text-white' : 'border-line')}>
                  {s.id === selectedId && <Check size={14} strokeWidth={3} />}
                </span>
              }
            />
          ))}
        </div>
      </Scroll>
      <Footer className="border-t border-line bg-card">
        {selected ? (
          <>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="truncate text-[14px] font-medium">{selected.s.name}</div>
                <div className="text-[12px] text-ink-3">
                  {selected.d != null ? `${distance(selected.d)} · 步行约 ${walkMin(selected.d)} 分钟` : typeLabel(selected.s.type)}
                  {selected.s.status === 'limited' && ' · 容量有限，建议尽快前往'}
                </div>
              </div>
              <button type="button" className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border border-line px-4 text-[13px]" onClick={() => toast('原型不调用真实导航。请按地图上的路线示意前往。')}>
                <Navigation size={15} strokeWidth={1.6} /> 导航
              </button>
            </div>
            <Btn to={`/scan/${pkg.id}/confirm/${selected.s.id}`}>我已到达网点，去确认</Btn>
          </>
        ) : (
          <Btn disabled>附近暂无可用网点</Btn>
        )}
      </Footer>
    </Page>
  )
}

/* ---------- S6: confirm at the station (the second, independent step) ---------- */

const MAX_TRIES = 5

export function ConfirmReturn() {
  const { id, sid } = useParams()
  const nav = useNavigate()
  const pkg = usePkg()
  const station = stationById(sid)
  const all = useMapStations()
  const submit = useStore((s) => s.submitHandover)
  const verify = useStore((s) => s.verifyReturn)
  const [tab, setTab] = useState<'scan' | 'staff'>('scan')
  const [scanning, setScanning] = useState(false)
  const [mismatch, setMismatch] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [tries, setTries] = useState(0)
  const [codeErr, setCodeErr] = useState(false)
  const [phase, setPhase] = useState<'confirm' | 'verifying' | 'failed'>(pkg?.status === 'returning' ? 'verifying' : 'confirm')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // system verification runs after the hand-over, never before
  useEffect(() => {
    if (phase !== 'verifying' || !id) return
    const t = setTimeout(() => {
      const res = verify(id)
      if (res.ok || res.reason === 'duplicate') nav(`/scan/${id}/success`, { replace: true })
      else if (res.reason === 'rejected') setPhase('failed')
    }, 2800)
    return () => clearTimeout(t)
  }, [phase, id, verify, nav])

  if (!pkg || !station) return <Missing />
  const me = all.find((s) => s.id === station.id)!
  if (phase === 'confirm' && pkg.status !== 'pending') return <Navigate to={pkg.status === 'returning' ? `/packages/${pkg.id}` : `/scan/${pkg.id}/success`} replace />

  const handover = (method: 'scan' | 'staff') => {
    const res = submit(pkg.id, station.id, method)
    if (res.ok) setPhase('verifying')
    else toast(res.reason === 'station' ? `该网点当前${STATUS_META[me.status].zh}，请更换网点` : res.reason === 'type' ? `该网点不接收${pkgTypeName(pkg.type)}` : '包装状态已变化，请返回重试')
  }

  const simulateScan = (target: string) => {
    if (scanning) return
    setMismatch(null)
    setScanning(true)
    timer.current = setTimeout(() => {
      setScanning(false)
      if (target === station.id) handover('scan')
      else setMismatch(target)
    }, 1100)
  }

  const submitCode = () => {
    if (code === station.code) return handover('staff')
    setTries(tries + 1)
    setCodeErr(true)
    setCode('')
  }

  if (phase === 'verifying')
    return (
      <Page tone="forest">
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <div className="relative grid h-28 w-28 place-items-center">
            <span className="absolute inset-0 animate-spin rounded-full border-[3px] border-forest-3 border-t-sprout [animation-duration:1.1s]" />
            <PkgArt type={pkg.type} size={72} />
          </div>
          <h1 className="mt-8 text-[24px] font-normal">已交付，系统核验中</h1>
          <p className="mt-2 text-[14px] leading-6 text-on-forest-2">正在与 {station.name} 的收件记录核对。核验通过后积分才会到账。</p>
          <div className="mt-8 w-full max-w-[280px]">
            <Steps total={3} current={2} tone="dark" labels={['已识别包装', '网点已确认', '系统核验']} />
          </div>
          <Pill tone="dark" className="mt-8">
            当前状态 · {statusMeta('returning').en} {statusMeta('returning').zh}
          </Pill>
        </div>
      </Page>
    )

  if (phase === 'failed')
    return (
      <Page>
        <TopBar title="归还确认" backTo={`/packages/${pkg.id}`} />
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <Thumb tone="clay" size={72}>
            <X size={30} strokeWidth={1.75} />
          </Thumb>
          <h1 className="mt-6 text-[22px] font-medium">核验未通过</h1>
          <p className="mt-2 text-[14px] leading-6 text-ink-2">网点没有登记到包装 {pkg.id}。包装已恢复为「待归还」，本次未发放积分。</p>
        </div>
        <Footer>
          <Btn to={`/scan/${pkg.id}/station`} replace>
            重新归还
          </Btn>
          <Btn variant="secondary" className="mt-3" to={`/packages/${pkg.id}/appeal`}>
            我确实已交付，提交申诉
          </Btn>
        </Footer>
      </Page>
    )

  const other = all.find((s) => s.id === mismatch)
  const otherUsable = other && (other.status === 'available' || other.status === 'limited') && other.accepts.includes(pkg.type)
  const sample = all.find((s) => s.id !== station.id && s.status === 'available' && s.accepts.includes(pkg.type))
  const locked = tries >= MAX_TRIES

  return (
    <Page tone="ink">
      <TopBar title="归还确认" tone="glass" />
      <div className="shrink-0 px-5">
        <div className="rounded-full bg-white/10 p-1">
          <div className="flex" role="tablist">
            {([['scan', '扫网点码', QrCode], ['staff', '工作人员确认', UserRoundCheck]] as const).map(([k, label, Icon]) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('flex h-10 flex-1 items-center justify-center gap-2 rounded-full text-[13px] transition', tab === k ? 'bg-white font-medium text-ink' : 'text-white/70')}>
                <Icon size={16} strokeWidth={1.6} /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {tab === 'scan' ? (
        <Viewfinder scanning={scanning} hint={scanning ? '正在识别网点码…' : '扫描网点张贴的二维码，或回收柜屏幕上的二维码'}>
          <QrCode size={96} strokeWidth={1} className="opacity-40" />
        </Viewfinder>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
          <Thumb tone="forest" size={64}>
            <UserRoundCheck size={28} strokeWidth={1.5} />
          </Thumb>
          <p className="mt-5 text-[14px] leading-6 text-white/80">把包装交给工作人员，请对方在收件后告诉你 6 位确认码。</p>
        </div>
      )}

      <div className="shrink-0 rounded-t-[28px] bg-card px-5 pt-5 pb-5 text-ink">
        <div className="flex items-center gap-3">
          <PkgThumb type={pkg.type} size={44} />
          <div className="min-w-0 flex-1">
            <div className="tnum truncate text-[15px] font-medium">{pkg.id}</div>
            <div className="truncate text-[12px] text-ink-3">归还至 {station.name}</div>
          </div>
          <PkgPill status={pkg.status} />
        </div>

        {tab === 'scan' ? (
          <div className="mt-4 space-y-3">
            {mismatch && other && (
              <div className="rounded-2xl bg-clay-soft p-4 text-clay-ink" role="alert">
                <div className="flex items-center gap-2 text-[14px] font-medium">
                  <CircleAlert size={16} strokeWidth={2} /> 网点不一致
                </div>
                <p className="mt-1 text-[13px] leading-5">你扫描的是「{other.name}」，与所选网点不同。包装状态未改变。</p>
                {otherUsable && (
                  <button type="button" className="mt-3 h-9 rounded-full bg-clay px-4 text-[13px] font-medium text-white" onClick={() => { setMismatch(null); nav(`/scan/${pkg.id}/confirm/${other.id}`, { replace: true }) }}>
                    改为在该网点归还
                  </button>
                )}
              </div>
            )}
            <Btn disabled={scanning} onClick={() => simulateScan(station.id)}>
              <ScanLine size={18} strokeWidth={1.75} /> 模拟扫描本网点的二维码
            </Btn>
            {sample && (
              <Btn variant="secondary" size="md" disabled={scanning} onClick={() => simulateScan(sample.id)}>
                模拟扫到其他网点的码
              </Btn>
            )}
          </div>
        ) : station.confirm === 'self' ? (
          <div className="mt-4 rounded-2xl bg-mist p-4 text-[13px] leading-5 text-ink-2">这是自助网点，没有工作人员值守，请使用「扫网点码」完成确认。</div>
        ) : (
          <div className="mt-4">
            <label className="block">
              <span className="flex items-center justify-between text-[12px] text-ink-3">
                6 位确认码 <DemoTag>演示确认码 {station.code}</DemoTag>
              </span>
              <input
                value={code}
                onChange={(e) => { setCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setCodeErr(false) }}
                inputMode="numeric"
                disabled={locked}
                placeholder="······"
                aria-invalid={codeErr}
                className={cx('num mt-2 h-14 w-full rounded-2xl border bg-paper text-center text-[26px] tracking-[0.4em] outline-none', codeErr ? 'border-clay' : 'border-line focus:border-forest')}
              />
            </label>
            {locked ? (
              <p className="mt-2 text-[12px] text-clay" role="alert">输错次数过多，请改用「扫网点码」，或联系网点工作人员。</p>
            ) : codeErr ? (
              <p className="mt-2 text-[12px] text-clay" role="alert">确认码不正确，还可以尝试 {MAX_TRIES - tries} 次。包装状态未改变。</p>
            ) : null}
            <Btn className="mt-3" disabled={code.length !== 6 || locked} onClick={submitCode}>
              确认交付
            </Btn>
          </div>
        )}
      </div>
    </Page>
  )
}

/* ---------- S7: success ---------- */

function useReturnRecord(pkg: Pkg | undefined) {
  const returns = useStore((s) => s.returns)
  return pkg ? returns.find((r) => r.id === cycleId(pkg)) : undefined
}

export function ReturnSuccess() {
  const pkg = usePkg()
  const rec = useReturnRecord(pkg)
  if (!pkg) return <Missing />
  if (!rec) return <Navigate to={`/packages/${pkg.id}`} replace />
  const waste = kg(rec.wasteG)
  const co2 = kg(rec.co2G)
  return (
    <Page>
      <Scroll className="px-5 pt-10 pb-4">
        <div className="flex flex-col items-center text-center">
          <span className="animate-pop grid h-20 w-20 place-items-center rounded-full bg-leaf text-white">
            <Check size={36} strokeWidth={2.25} />
          </span>
          <h1 className="mt-6 text-[28px] font-normal tracking-tight">归还成功</h1>
          <p className="mt-2 text-[14px] text-ink-2">系统已核验通过，这件包装开始了它的下一段旅程。</p>
        </div>

        <Card className="mt-8 p-5">
          <div className="flex items-center gap-3">
            <PkgThumb type={pkg.type} />
            <div className="min-w-0 flex-1">
              <div className="num truncate text-[20px]">{pkg.id}</div>
              <div className="text-[13px] text-ink-3">第 {pkg.cycle} 次循环 · {pkgTypeName(pkg.type)}</div>
            </div>
            <PkgPill status="returned" />
          </div>
          <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-5">
            <Field label="归还网点" className="col-span-2">{rec.stationName}</Field>
            <Field label="归还时间">{dateTime(rec.at)}</Field>
            <Field label="是否按时">{rec.onTime ? '按时归还' : '超过 7 天'}</Field>
          </div>
        </Card>

        <Card to="/deposit" className="mt-4 p-5">
          <div className="flex items-start gap-3">
            <Thumb tone={pkg.depositMode === 'paid' ? 'amber' : 'leaf'}><WalletCards size={20} strokeWidth={1.7} /></Thumb>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-medium">{pkg.depositMode === 'paid' ? '押金退款已启动' : '本轮使用平台免押'}</div>
              <p className="mt-1 text-[13px] leading-5 text-ink-2">
                {pkg.depositMode === 'paid' ? `¥${pkg.depositAmount} 正在模拟原路退回；退款与积分分别记账。` : '归还记录已更新，将用于之后的续途平台免押资格判断。'}
              </p>
            </div>
            <ArrowRight size={17} className="mt-1 shrink-0 text-ink-3" />
          </div>
        </Card>

        <Card className="mt-4 p-5">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-medium">本次环保贡献</span>
            <DemoTag />
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Stat label="减少包装废弃物" value={waste.value} unit={waste.unit} />
            <Stat label="估算减排 CO₂" value={co2.value} unit={co2.unit} />
          </div>
        </Card>
      </Scroll>
      <Footer>
        <Btn to={`/scan/${pkg.id}/points`} replace>
          查看积分到账 · +{rec.points}
        </Btn>
        <Btn variant="ghost" size="md" className="mt-2" to={`/packages/${pkg.id}`} replace>
          查看包装去向
        </Btn>
      </Footer>
    </Page>
  )
}

/* ---------- S8: points credited ---------- */

export function PointsCredited() {
  const pkg = usePkg()
  const rec = useReturnRecord(pkg)
  const sum = useSummary()
  if (!pkg) return <Missing />
  if (!rec) return <Navigate to={`/packages/${pkg.id}`} replace />
  return (
    <Page tone="forest">
      <Scroll className="px-5 pt-12 pb-4">
        <div className="text-center">
          <div className="text-[13px] text-on-forest-2">积分已到账</div>
          <div className="num animate-pop mt-3 text-[72px] leading-none">+{rec.points}</div>
          <div className="mt-4 text-[14px] text-on-forest-2">
            当前余额 <span className="tnum text-on-forest">{n(sum.balance)}</span> 积分
          </div>
        </div>

        <div className="mt-10 rounded-card bg-forest-2 p-5">
          <div className="text-[13px] text-on-forest-2">到账明细</div>
          <ul className="mt-3 divide-y divide-forest-3">
            {rec.breakdown.map((b) => (
              <li key={b.label} className="flex justify-between py-3 text-[15px]">
                <span>{b.label}</span>
                <span className="tnum text-sprout">+{b.points}</span>
              </li>
            ))}
          </ul>
        </div>

        <Link to="/deposit" className="mt-4 flex items-center gap-3 rounded-card border border-forest-3 bg-forest-2 p-4 text-on-forest">
          <WalletCards size={20} strokeWidth={1.6} className="text-sprout" />
          <span className="min-w-0 flex-1">
            <span className="block text-[14px] font-medium">{pkg.depositMode === 'paid' ? depositStatusLabel[effectiveDepositStatus(pkg)] : '本轮信用免押'}</span>
            <span className="mt-0.5 block text-[12px] text-on-forest-2">积分不会抵扣押金，查看独立押金记录</span>
          </span>
          <ArrowRight size={17} />
        </Link>

        {sum.next && (
          <div className="mt-4 rounded-card bg-forest-2 p-5">
            <div className="flex items-center justify-between text-[13px]">
              <span>{sum.tier.name}</span>
              <span className="text-on-forest-2">{sum.next.name}</span>
            </div>
            <div className="mt-3">
              <Meter value={sum.impact.count - sum.tier.min} max={sum.next.min - sum.tier.min} dark />
            </div>
            <div className="mt-2 text-[12px] text-on-forest-2">
              累计归还 {sum.impact.count} 件 · 再归还 {sum.next.min - sum.impact.count} 件升级
            </div>
          </div>
        )}
      </Scroll>
      <Footer>
        <Btn variant="onDark" to="/rewards" replace>
          去兑换
        </Btn>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <Btn variant="ghost" size="md" className="text-on-forest-2" to="/impact" replace>
            查看环保贡献
          </Btn>
          <Btn variant="ghost" size="md" className="text-on-forest-2" to="/" replace>
            回到首页
          </Btn>
        </div>
      </Footer>
    </Page>
  )
}
