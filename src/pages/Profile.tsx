import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Award, ChevronDown, ChevronRight, FlaskConical, Flame, Gift, Headset, History as HistoryIcon, Leaf, Lock, LogOut, MapPin, Navigation, PackageCheck, RotateCcw, Settings as SettingsIcon, Sprout, Trophy, UserPlus } from 'lucide-react'
import { Art3D, type Art3DName } from '../components/art'
import { Avatar, PkgThumb } from '../components/bits'
import { Btn, Card, cx, DemoTag, Empty, Field, Footer, Meter, Page, Pill, PkgPill, Row, Scroll, Sheet, StationPill, Stat, Thumb, toast, Toggle, TopBar } from '../components/ui'
import { STATIONS, statusOf } from '../data/stations'
import { deadlineStage } from '../lib/deposit'
import { dateTime, kg, monthDay, n } from '../lib/format'
import { assetUrl } from '../lib/assets'
import type { ReturnRecord } from '../lib/rules'
import { couponStatus, useDepositSummary, useStore, useSummary } from '../store/useStore'
import { PKG_STATUS, pkgTypeName, statusIndex } from '../store/types'
import { focusPackage } from './Home'

function Menu({ items }: { items: { to: string; art: Art3DName; label: string; value?: string | number }[] }) {
  return (
    <Card className="divide-y divide-line px-4">
      {items.map((it) => (
        <Link key={it.to} to={it.to} className="flex items-center gap-3 py-3">
          <Art3D name={it.art} size={30} />
          <span className="flex-1 text-[15px]">{it.label}</span>
          {it.value != null && it.value !== '' && <span className="tnum text-[13px] text-ink-3">{it.value}</span>}
          <ChevronRight size={18} strokeWidth={1.75} className="text-ink-3" />
        </Link>
      ))}
    </Card>
  )
}

export function Profile() {
  const user = useStore((s) => s.user)
  const packages = useStore((s) => s.packages)
  const coupons = useStore((s) => s.coupons)
  const returns = useStore((s) => s.returns)
  const sum = useSummary()
  const deposit = useDepositSummary()
  const unused = coupons.filter((c) => couponStatus(c) === 'unused').length
  // 和首页「归还进度」是同一件；都没有时再看刚发货的
  const current = focusPackage(packages) ?? packages.find((x) => x.status === 'shipped')
  const deadline = current ? deadlineStage(current) : null
  const urgent = deadline?.stage === 'grace' || deadline?.stage === 'manual_review'
  const recent = [...returns].sort((x, y) => y.at - x.at).slice(0, 6)

  const tiles: { to: string; art: Art3DName; label: string; value: string }[] = [
    { to: '/points', art: 'coins', label: '我的积分', value: n(sum.balance) },
    { to: '/coupons', art: 'ticket', label: '优惠券', value: `${unused} 张` },
    { to: '/deposit', art: 'wallet', label: '押金与免押', value: deposit.pendingRefund ? `¥${deposit.pendingRefund} 待退` : deposit.frozen ? `¥${deposit.frozen} 冻结` : '无待处理' },
  ]

  return (
    <Page>
      <Scroll className="px-5 pb-4">
        <header className="flex justify-end pt-2">
          <Link to="/settings" aria-label="设置与隐私" className="grid h-11 w-11 place-items-center rounded-full bg-card shadow-card">
            <SettingsIcon size={20} strokeWidth={1.5} />
          </Link>
        </header>

        <div className="-mt-4 flex flex-col items-center text-center">
          <Link to="/profile/edit" aria-label="编辑个人资料" className="flex flex-col items-center">
            <span className="rounded-full bg-card p-1.5 shadow-card">
              {/* 头像里的人是续途自己的 3D 半身像（演示头像，不是真人照片） */}
              <span className="block h-[96px] w-[96px] overflow-hidden rounded-full bg-leaf-soft bg-no-repeat" style={{ backgroundImage: `url(${assetUrl('3d/avatar.webp')})`, backgroundSize: '132px 132px', backgroundPosition: 'center 2px' }} role="img" aria-label={`${user.name}的头像`} />
            </span>
            <h1 className="mt-3 text-[24px] leading-8 font-normal tracking-tight">{user.name}</h1>
            <p className="mt-0.5 text-[13px] text-ink-2">
              {user.city} · {user.community}
            </p>
          </Link>
        </div>

        {/* 三个常用入口 */}
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {tiles.map((t) => (
            <Link key={t.to} to={t.to} className="flex min-w-0 flex-col items-center rounded-[18px] bg-card px-1 pt-3.5 pb-3 text-center shadow-card">
              <Art3D name={t.art} size={34} />
              <span className="mt-2 text-[13px] whitespace-nowrap">{t.label}</span>
              <span className="tnum mt-0.5 max-w-full truncate text-[12px] text-ink-2">{t.value}</span>
            </Link>
          ))}
        </div>

        <div className="mt-3">
        {/* 当前包装：最需要处理的那一件 */}
        {current ? (
          <Card to={`/packages/${current.id}`} className="flex items-center gap-3 p-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[19px] leading-7">
                <Navigation size={17} strokeWidth={1.75} className="shrink-0 fill-ink" />
                当前包装
              </div>
              <div className="tnum mt-0.5 truncate text-[13px] text-ink-3">编号 {current.id}</div>
              <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
                <PkgPill status={current.status} />
                {current.status === 'pending' &&
                  (urgent ? <span className="text-[13px] text-amber-ink">{deadline!.label}</span> : current.returnDueAt && <span className="tnum text-[13px]">{monthDay(current.returnDueAt)}前归还</span>)}
              </div>
            </div>
            {/* 整只袋子完整地放在卡片里，不裁切 */}
            {/* 用户自己的包装设计（深蓝翻盖循环袋），用户点名要的，不要换回通用的 bag */}
            <Art3D name="deposit-bag" size={96} className="shrink-0" />
          </Card>
        ) : (
          <Card to="/packages" className="p-4">
            <div className="text-[17px]">现在没有要归还的包装</div>
            <div className="mt-0.5 text-[13px] text-ink-3">查看全部 {packages.length} 件包装</div>
          </Card>
        )}

        {/* 回收记录：横向滑动 */}
        {recent.length > 0 && (
          <div className="no-scrollbar -mx-5 mt-3 flex gap-3 overflow-x-auto px-5 pb-1">
            {recent.map((r) => (
              <Card key={r.id} to="/history" className="flex h-[148px] w-[150px] shrink-0 flex-col p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="tnum min-w-0 truncate text-[13px]">{r.pkgId}</span>
                  <ArrowUpRight size={17} strokeWidth={1.75} className="shrink-0" />
                </div>
                <div className="tnum mt-1 text-[12px] text-ink-3">+{r.points} 积分</div>
                <div className="mt-auto">
                  <span className="inline-flex h-7 items-center rounded-full bg-ok-soft px-3 text-[12px] whitespace-nowrap text-ok">{r.onTime ? '按时归还' : '已归还'}</span>
                </div>
                <div className="mt-1.5">
                  <Pill tone="gray" className="tnum">
                    {monthDay(r.at)}
                  </Pill>
                </div>
              </Card>
            ))}
            <Card to="/history" className="grid h-[148px] w-[104px] shrink-0 place-items-center p-3.5 text-center text-[13px] text-ink-2">
              <span>
                全部
                <br />
                <span className="tnum">{sum.impact.count}</span> 次记录
              </span>
            </Card>
          </div>
        )}

        <div className="mt-3 space-y-3">
          <Menu
            items={[
              { to: '/packages', art: 'bag', label: '我的包装', value: `${packages.length} 件` },
              { to: '/impact', art: 'tree', label: '环保贡献' },
              { to: '/achievements', art: 'trophy', label: '环保成就' },
              { to: '/partners', art: 'store', label: '合作商家', value: '4 家' },
              { to: '/support', art: 'phone', label: '客服与反馈' },
            ]}
          />
          <Menu
            items={[
              { to: '/identity', art: 'consumer', label: '切换身份', value: '当前：消费者' },
              { to: '/demo', art: 'chart', label: '演示控制台', value: '原型专用' },
            ]}
          />
        </div>
        <p className="pt-4 pb-2 text-center text-[12px] text-ink-3">续途原型 v0.1 · 全部数据为模拟数据</p>
        </div>
      </Scroll>
    </Page>
  )
}

const COMMUNITIES = ['梧桐里', '澄江苑', '银杏花园', '栖云公寓', '青柠社区']

export function EditProfile() {
  const user = useStore((s) => s.user)
  const update = useStore((s) => s.updateUser)
  const nav = useNavigate()
  const [name, setName] = useState(user.name)
  const [community, setCommunity] = useState(user.community)
  const valid = name.trim().length >= 1 && name.trim().length <= 12
  return (
    <Page>
      <TopBar title="个人资料" />
      <Scroll className="space-y-5 px-5 pb-4">
        <div className="flex flex-col items-center pt-2">
          <Avatar name={name || '·'} size={84} />
          <button type="button" className="mt-3 text-[13px] text-ink-2" onClick={() => toast('原型不支持上传头像')}>
            更换头像
          </button>
        </div>
        <label className="block">
          <span className="mb-2 block px-1 text-[13px] text-ink-3">昵称</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={12} className="h-14 w-full rounded-2xl border border-line bg-card px-4 text-[16px] outline-none focus:border-forest" />
        </label>
        <div>
          <span className="mb-2 block px-1 text-[13px] text-ink-3">手机号</span>
          <div className="flex h-14 items-center justify-between rounded-2xl bg-mist px-4 text-[16px] text-ink-2">
            <span className="tnum">{user.phone}</span>
            <DemoTag>演示账号</DemoTag>
          </div>
        </div>
        <fieldset>
          <legend className="mb-2 px-1 text-[13px] text-ink-3">所在小区（用于小区排行榜）</legend>
          <div className="flex flex-wrap gap-2">
            {COMMUNITIES.map((c) => (
              <button key={c} type="button" aria-pressed={community === c} onClick={() => setCommunity(c)} className={cx('h-10 rounded-full px-4 text-[14px]', community === c ? 'bg-forest text-on-forest' : 'border border-line bg-card')}>
                {c}
              </button>
            ))}
          </div>
        </fieldset>
      </Scroll>
      <Footer>
        <Btn
          disabled={!valid}
          onClick={() => {
            update({ name: name.trim(), community })
            toast('已保存')
            nav(-1)
          }}
        >
          保存
        </Btn>
      </Footer>
    </Page>
  )
}

export function Achievements() {
  const sum = useSummary()
  const coupons = useStore((s) => s.coupons)
  const invited = useStore((s) => s.invited)
  const count = sum.impact.count
  const list = [
    { icon: Sprout, name: '第一步', desc: '完成第一次归还', value: count, goal: 1 },
    { icon: PackageCheck, name: '循环常客', desc: '累计归还 5 件', value: count, goal: 5 },
    { icon: Award, name: '十次循环', desc: '累计归还 10 件', value: count, goal: 10 },
    { icon: Trophy, name: '绿色先锋', desc: '累计归还 20 件', value: count, goal: 20 },
    { icon: Flame, name: '四周不断', desc: '连续 4 周归还', value: sum.streak.weeks, goal: 4 },
    { icon: Leaf, name: '减废 1 公斤', desc: '累计减少 1 kg 包装废弃物', value: sum.impact.wasteG, goal: 1000, unit: 'g' },
    { icon: Gift, name: '第一次兑换', desc: '用积分兑换任意商品', value: coupons.length, goal: 1 },
    { icon: UserPlus, name: '带动一人', desc: '邀请 1 位好友完成首次归还', value: invited.length, goal: 1 },
  ]
  const earned = list.filter((a) => a.value >= a.goal).length
  return (
    <Page>
      <TopBar title="环保成就" />
      <Scroll className="px-5 pb-6">
        <Card tone="forest" className="flex items-center justify-between p-5">
          <div>
            <div className="text-[13px] text-on-forest-2">已获得</div>
            <div className="num mt-1 text-[44px] leading-none">
              {earned}
              <span className="text-[20px] text-on-forest-2"> / {list.length}</span>
            </div>
          </div>
          <Award size={56} strokeWidth={1} className="text-sprout" />
        </Card>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {list.map((a) => {
            const done = a.value >= a.goal
            return (
              <Card key={a.name} className={cx('p-4', !done && 'bg-card/60')}>
                <div className="flex items-start justify-between">
                  <Thumb tone={done ? 'forest' : 'mist'} size={52}>
                    {done ? <a.icon size={24} strokeWidth={1.4} /> : <Lock size={20} strokeWidth={1.5} className="text-ink-3" />}
                  </Thumb>
                  {done && <Pill tone="leaf" className="h-6 px-2 text-[11px]">已获得</Pill>}
                </div>
                <div className={cx('mt-3 text-[15px] font-medium', !done && 'text-ink-2')}>{a.name}</div>
                <div className="mt-0.5 h-8 text-[12px] leading-4 text-ink-3">{a.desc}</div>
                {!done && (
                  <div className="mt-2">
                    <Meter value={a.value} max={a.goal} />
                    <div className="tnum mt-1 text-[11px] text-ink-3">
                      {n(Math.min(a.value, a.goal))} / {n(a.goal)} {a.unit ?? ''}
                    </div>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      </Scroll>
    </Page>
  )
}

export function History() {
  const returns = useStore((s) => s.returns)
  const [open, setOpen] = useState<ReturnRecord | null>(null)
  const list = [...returns].sort((a, b) => b.at - a.at)
  const sum = useSummary()
  return (
    <Page>
      <TopBar title="回收记录" />
      <Scroll className="px-5 pb-6">
        <div className="mb-4 grid grid-cols-3 gap-3 px-1">
          <Stat label="归还次数" value={sum.impact.count} unit="次" />
          <Stat label="按时归还" value={returns.filter((r) => r.onTime).length} unit="次" />
          <Stat label="获得积分" value={n(returns.reduce((a, r) => a + r.points, 0))} />
        </div>
        {list.length === 0 ? (
          <Empty icon={<HistoryIcon size={26} strokeWidth={1.5} />} title="还没有回收记录" action={<Btn size="sm" to="/scan">去扫码归还</Btn>} />
        ) : (
          <Card className="divide-y divide-line px-4">
            {list.map((r) => (
              <Row
                key={r.id}
                onClick={() => setOpen(r)}
                thumb={<PkgThumb type={r.type} size={44} />}
                title={<span className="tnum">{r.pkgId}</span>}
                sub={`${dateTime(r.at)} · ${r.stationName}`}
                right={<span className="tnum shrink-0 text-[15px] text-forest">+{r.points}</span>}
              />
            ))}
          </Card>
        )}
      </Scroll>
      <Sheet open={!!open} onClose={() => setOpen(null)}>
        {open && (
          <>
            <div className="flex items-center gap-3">
              <PkgThumb type={open.type} />
              <div className="min-w-0 flex-1">
                <div className="num truncate text-[20px]">{open.pkgId}</div>
                <div className="text-[13px] text-ink-3">
                  {pkgTypeName(open.type)} · 循环编号 {open.id}
                </div>
              </div>
              <Pill tone="leaf">{open.onTime ? '按时归还' : '已归还'}</Pill>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-line pt-5">
              <Field label="归还网点" className="col-span-2">
                {open.stationName}
              </Field>
              <Field label="归还时间">{dateTime(open.at)}</Field>
              <Field label="减废 / 减排（演示）">
                {kg(open.wasteG).value} {kg(open.wasteG).unit} / {kg(open.co2G).value} {kg(open.co2G).unit}
              </Field>
            </div>
            <ul className="mt-5 space-y-2 border-t border-line pt-4">
              {open.breakdown.map((b) => (
                <li key={b.label} className="flex justify-between text-[14px]">
                  <span className="text-ink-2">{b.label}</span>
                  <span className="tnum">+{b.points}</span>
                </li>
              ))}
              <li className="flex justify-between pt-2 text-[15px] font-medium">
                <span>合计</span>
                <span className="tnum">+{open.points}</span>
              </li>
            </ul>
          </>
        )}
      </Sheet>
    </Page>
  )
}

const FAQ = [
  { q: '扫了包装码，为什么还没有积分？', a: '扫包装码只是识别包装。需要把包装送到回收网点，扫描网点二维码或由工作人员确认，系统核验通过后积分才会到账。' },
  { q: '网点显示「已满」怎么办？', a: '已满的网点暂时无法接收包装。可以在地图上换一个状态为 Available（正常回收）或 Limited（容量有限）的网点。' },
  { q: '超过 7 天还能归还吗？', a: '可以。超过 7 天仍能获得基础积分，只是没有按时归还奖励。' },
  { q: '逾期会立刻失去免押资格吗？', a: '不会。普通逾期不直接等于恶意失信。宽限期内仍可正常归还；平台会结合历史归还、异常订单和申诉处理情况判断。' },
  { q: '归还后押金什么时候退？', a: '扫描包装码不会触发退款。只有网点确认收到且系统核验通过后，支付过的押金才进入原路退款流程。当前原型仅模拟该状态。' },
  { q: '我确实交付了，但核验未通过', a: '包装会恢复为「待归还」。你可以在包装详情页提交申诉，说明交付的时间和网点。' },
  { q: '兑换后可以退回积分吗？', a: '兑换成功后积分不可退回。请在确认页核对商品和扣减的积分。' },
]

export function Support() {
  const send = useStore((s) => s.sendFeedback)
  const [open, setOpen] = useState<number | null>(0)
  const [text, setText] = useState('')
  return (
    <Page>
      <TopBar title="客服与反馈" />
      <Scroll className="space-y-4 px-5 pb-6">
        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">常见问题</h2>
          <Card className="divide-y divide-line px-5">
            {FAQ.map((f, i) => (
              <div key={f.q}>
                <button type="button" className="flex w-full items-center justify-between gap-3 py-4 text-left text-[15px]" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                  {f.q}
                  <ChevronDown size={18} strokeWidth={1.75} className={cx('shrink-0 text-ink-3 transition-transform', open === i && 'rotate-180')} />
                </button>
                {open === i && <p className="pb-4 text-[14px] leading-6 text-ink-2">{f.a}</p>}
              </div>
            ))}
          </Card>
        </section>

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">意见反馈</h2>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 300))}
            rows={5}
            placeholder="告诉我们哪里不好用，或者你希望增加什么"
            aria-label="意见反馈"
            className="w-full resize-none rounded-card border border-line bg-card p-4 text-[15px] leading-6 outline-none placeholder:text-ink-3 focus:border-forest"
          />
          <div className="mt-1 flex items-center justify-between px-1 text-[12px] text-ink-3">
            <span>原型只把反馈保存在本机</span>
            <span>{text.length} / 300</span>
          </div>
          <Btn
            className="mt-3"
            disabled={text.trim().length < 5}
            onClick={() => {
              send(text.trim())
              setText('')
              toast('已收到，谢谢你的反馈')
            }}
          >
            提交反馈
          </Btn>
        </section>

        <Card className="flex items-center gap-3 p-4">
          <Thumb tone="mist">
            <Headset size={20} strokeWidth={1.5} />
          </Thumb>
          <div className="min-w-0 flex-1">
            <div className="text-[15px]">在线客服</div>
            <div className="text-[12px] text-ink-3">原型未接入人工客服</div>
          </div>
          <Pill tone="gray">未开通</Pill>
        </Card>
      </Scroll>
    </Page>
  )
}

export function Settings() {
  const prefs = useStore((s) => s.prefs)
  const setPref = useStore((s) => s.setPref)
  const granted = useStore((s) => s.locationGranted)
  const setLocation = useStore((s) => s.setLocation)
  const nav = useNavigate()
  const notify: { key: keyof typeof prefs; label: string; sub: string }[] = [
    { key: 'notifyReturn', label: '归还结果', sub: '核验通过或未通过时提醒' },
    { key: 'notifyPoints', label: '积分变动', sub: '积分到账、兑换成功' },
    { key: 'notifyCoupon', label: '优惠券到期', sub: '到期前 3 天提醒' },
    { key: 'notifyActivity', label: '活动与挑战', sub: '新活动上线、任务可领取' },
  ]
  return (
    <Page>
      <TopBar title="隐私及账户设置" />
      <Scroll className="space-y-4 px-5 pb-6">
        <section>
          <h2 className="mb-3 px-1 text-[13px] text-ink-3">消息通知</h2>
          <Card className="divide-y divide-line px-5">
            {notify.map((x) => (
              <div key={x.key} className="flex items-center gap-3 py-4">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px]">{x.label}</div>
                  <div className="text-[12px] text-ink-3">{x.sub}</div>
                </div>
                <Toggle checked={prefs[x.key]} onChange={(v) => setPref(x.key, v)} label={x.label} />
              </div>
            ))}
          </Card>
        </section>

        <section>
          <h2 className="mb-3 px-1 text-[13px] text-ink-3">隐私</h2>
          <Card className="divide-y divide-line px-5">
            <div className="flex items-center gap-3 py-4">
              <MapPin size={20} strokeWidth={1.5} className="shrink-0 text-ink-2" />
              <div className="min-w-0 flex-1">
                <div className="text-[15px]">位置信息</div>
                <div className="text-[12px] text-ink-3">用于计算与网点的距离。原型使用固定的模拟位置。</div>
              </div>
              <Toggle checked={!!granted} onChange={setLocation} label="位置信息" />
            </div>
            <div className="py-4 text-[13px] leading-6 text-ink-2">
              <div className="mb-1 text-[15px] text-ink">我们收集什么</div>
              包装编号与归还记录、你授权的位置、所选小区。包装上的快递面单信息不会被采集，归还前请撕下面单。
            </div>
            <button type="button" className="flex w-full items-center justify-between py-4 text-left text-[15px]" onClick={() => toast('原型没有可导出的真实数据')}>
              导出我的数据 <ChevronRight size={18} className="text-ink-3" />
            </button>
          </Card>
        </section>

        <section>
          <h2 className="mb-3 px-1 text-[13px] text-ink-3">账户</h2>
          <Card className="divide-y divide-line px-5">
            <button
              type="button"
              className="flex w-full items-center gap-3 py-4 text-left text-[15px]"
              onClick={() => {
                useStore.setState({ onboarded: false })
                nav('/welcome', { replace: true })
              }}
            >
              <LogOut size={20} strokeWidth={1.5} className="text-ink-2" /> 退出登录
            </button>
            <button type="button" className="flex w-full items-center gap-3 py-4 text-left text-[15px] text-clay" onClick={() => toast('演示账号无法注销')}>
              <Lock size={20} strokeWidth={1.5} /> 注销账号
            </button>
          </Card>
        </section>
        <p className="text-center text-[12px] text-ink-3">续途原型 v0.1</p>
      </Scroll>
    </Page>
  )
}

/** Lets a presenter walk the whole loop without waiting for real logistics. */
export function DemoConsole() {
  const packages = useStore((s) => s.packages)
  const stationState = useStore((s) => s.stationState)
  const advance = useStore((s) => s.advancePackage)
  const setStation = useStore((s) => s.setStation)
  const failNext = useStore((s) => s.failNextVerify)
  const setFail = useStore((s) => s.setFailNextVerify)
  const reset = useStore((s) => s.reset)
  const [confirm, setConfirm] = useState(false)

  return (
    <Page>
      <TopBar title="演示控制台" />
      <Scroll className="space-y-4 px-5 pb-6">
        <div className="flex gap-3 rounded-card bg-mist p-4 text-[13px] leading-5 text-ink-2">
          <FlaskConical size={18} strokeWidth={1.6} className="mt-0.5 shrink-0" />
          <p>这里的开关只存在于原型中，用来代替真实的物流、清洁和网点系统，方便完整演示一轮循环。</p>
        </div>

        <Card className="flex items-center gap-3 p-5">
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium">让下一次核验失败</div>
            <div className="mt-0.5 text-[12px] leading-5 text-ink-3">用于演示「核验未通过 → 申诉」分支，触发一次后自动关闭</div>
          </div>
          <Toggle checked={failNext} onChange={setFail} label="让下一次核验失败" />
        </Card>

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">推进包装状态</h2>
          <Card className="divide-y divide-line px-4">
            {packages.map((p) => {
              const locked = p.status === 'pending' || p.status === 'returning'
              const next = PKG_STATUS[(statusIndex(p.status) + 1) % PKG_STATUS.length]
              return (
                <div key={p.id} className="flex items-center gap-3 py-3.5">
                  <PkgThumb type={p.type} size={40} />
                  <div className="min-w-0 flex-1">
                    <div className="tnum truncate text-[14px]">{p.id}</div>
                    <div className="mt-1">
                      <PkgPill status={p.status} />
                    </div>
                  </div>
                  {locked ? (
                    <span className="w-[104px] shrink-0 text-right text-[11px] leading-4 text-ink-3">{p.status === 'pending' ? '需走扫码归还流程' : '在包装详情刷新核验'}</span>
                  ) : (
                    <Btn size="sm" variant="secondary" onClick={() => advance(p.id)}>
                      → {next.zh}
                    </Btn>
                  )}
                </div>
              )
            })}
          </Card>
        </section>

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">网点容量与开关</h2>
          <Card className="divide-y divide-line px-4">
            {STATIONS.map((s) => {
              const st = stationState[s.id] ?? { used: 0, closed: false }
              return (
                <div key={s.id} className="py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="min-w-0 truncate text-[14px]">{s.name}</span>
                    <StationPill status={statusOf(s.capacity, st)} short />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="tnum flex-1 text-[12px] text-ink-3">
                      已用 {st.used} / {s.capacity}
                    </span>
                    <button type="button" className="h-8 rounded-full border border-line px-3 text-[12px]" onClick={() => setStation(s.id, { used: 0 })}>
                      清空
                    </button>
                    <button type="button" className="h-8 rounded-full border border-line px-3 text-[12px]" onClick={() => setStation(s.id, { used: Math.ceil(s.capacity * 0.85) })}>
                      有限
                    </button>
                    <button type="button" className="h-8 rounded-full border border-line px-3 text-[12px]" onClick={() => setStation(s.id, { used: s.capacity })}>
                      填满
                    </button>
                    <button type="button" aria-pressed={st.closed} className={cx('h-8 rounded-full px-3 text-[12px]', st.closed ? 'bg-ink text-white' : 'border border-line')} onClick={() => setStation(s.id, { closed: !st.closed })}>
                      {st.closed ? '已关闭' : '关闭'}
                    </button>
                  </div>
                </div>
              )
            })}
          </Card>
        </section>
      </Scroll>
      <Footer className="border-t border-line bg-card">
        <Btn variant="danger" onClick={() => setConfirm(true)}>
          <RotateCcw size={17} strokeWidth={1.75} /> 重置全部演示数据
        </Btn>
      </Footer>
      <Sheet open={confirm} onClose={() => setConfirm(false)}>
        <h2 className="text-[20px] font-medium">重置全部演示数据？</h2>
        <p className="mt-2 text-[14px] leading-6 text-ink-2">积分、包装状态、优惠券、收藏和通知都会恢复到初始状态。此操作无法撤销。</p>
        <div className="mt-6 space-y-3">
          <Btn
            variant="danger"
            onClick={() => {
              reset()
              setConfirm(false)
              toast('已恢复到初始演示数据')
            }}
          >
            确认重置
          </Btn>
          <Btn variant="secondary" onClick={() => setConfirm(false)}>
            取消
          </Btn>
        </div>
      </Sheet>
    </Page>
  )
}
