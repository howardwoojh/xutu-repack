import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, Check, CheckCheck, Clock3, Coins, MapPin, Megaphone, Mic, PackageCheck, ScanLine, Search, Settings2, Ticket, WalletCards } from 'lucide-react'
import { Art3D, Logo } from '../components/art'
import { Avatar } from '../components/bits'
import { Btn, Card, cx, DemoTag, Empty, IconBtn, Page, Pill, PkgPill, Scroll, SectionHead, Sheet, Thumb, TopBar } from '../components/ui'
import { ago, monthDay } from '../lib/format'
import { deadlineStage } from '../lib/deposit'
import { tasksOf, useStore } from '../store/useStore'
import { pkgTypeName, type Notice, type Pkg } from '../store/types'

/** The five user-facing beats of a return, mapped from the 7 lifecycle states. */
export function returnStep(p: Pkg) {
  return { shipped: 0, delivered: 1, pending: 2, returning: 3, returned: 4, cleaning: 4, ready: 4 }[p.status]
}

/** 首页「归还进度」优先显示最早到期的待归还包装，再看确认中、已签收和运输中的包装。 */
export function focusPackage(packages: Pkg[]) {
  const pending = packages.filter((p) => p.status === 'pending').sort((a, b) => (a.deliveredAt ?? 0) - (b.deliveredAt ?? 0))
  return pending[0] ?? packages.find((p) => p.status === 'returning') ?? packages.find((p) => p.status === 'delivered') ?? packages.find((p) => p.status === 'shipped')
}

const RETURN_BEATS = ['运输中', '已签收', '待归还', '网点确认', '归还成功']

/**
 * 首页「归还进度」卡片里的进度条（用户点名要「有进度在」）：一条实心的轨道，蓝色填到当前这一步，
 * 再往下一步伸出半段带流动斜纹的「进行中」，每一步下面写着名字。step 是 returnStep() 的结果（0–4）。
 * 只用在首页，其他页面的步骤点还是共用的 Steps。
 */
function ReturnProgress({ step }: { step: number }) {
  const last = RETURN_BEATS.length - 1
  const at = Math.min(step, last)
  const moving = step < last
  const pct = (i: number) => `${(i / last) * 100}%`
  return (
    <div role="img" aria-label={`归还进度：第 ${at + 1} 步，共 ${RETURN_BEATS.length} 步，${RETURN_BEATS[at]}`}>
      <div className="relative mx-[11px] h-[22px]">
        <span className="absolute inset-x-0 top-2 h-1.5 rounded-full bg-mist" />
        <span className="absolute top-2 left-0 h-1.5 rounded-full bg-leaf" style={{ width: pct(at) }} />
        {moving && (
          <span
            className="absolute top-2 h-1.5 animate-flow rounded-r-full bg-leaf-soft"
            style={{ left: pct(at), width: pct(0.5), backgroundImage: 'repeating-linear-gradient(115deg, var(--color-leaf) 0 3px, transparent 3px 6px)', backgroundSize: '12px 100%' }}
          />
        )}
        {RETURN_BEATS.map((b, i) => (
          <span
            key={b}
            style={{ left: pct(i) }}
            className={cx(
              'absolute top-0 grid h-[22px] w-[22px] -translate-x-1/2 place-items-center rounded-full border-[1.5px]',
              i < at || step > last ? 'border-leaf bg-leaf text-white' : i === at ? 'border-leaf bg-card text-leaf' : 'border-line bg-card',
            )}
          >
            {i < at || step > last ? <Check size={12} strokeWidth={3} /> : i === at ? <span className="h-2 w-2 rounded-full bg-leaf" /> : null}
          </span>
        ))}
      </div>
      {/* 每一步的名字对在各自的圆点下面：两头的靠边对齐，中间的居中 */}
      <div className="relative mx-[11px] mt-2 h-4">
        {RETURN_BEATS.map((b, i) => (
          <span
            key={b}
            style={i === 0 ? { left: -11 } : i === last ? { right: -11 } : { left: pct(i) }}
            className={cx('absolute top-0 text-[11px] leading-4 whitespace-nowrap', i > 0 && i < last && '-translate-x-1/2', i === at ? 'font-medium text-leaf-ink' : i < at ? 'text-ink' : 'text-ink-3')}
          >
            {b}
          </span>
        ))}
      </div>
    </div>
  )
}

/** 首页「归还进度」卡：用户要求字少，只留编号、状态、一句期限、进度条和「查看进度」。 */
function FocusPackage({ pkg }: { pkg: Pkg }) {
  const due = pkg.returnDueAt
  const deadline = deadlineStage(pkg)
  const urgent = deadline.stage === 'grace' || deadline.stage === 'manual_review'
  const pending = pkg.status === 'pending'
  return (
    <Card className="p-4">
      <Link to={`/packages/${pkg.id}`} className="flex items-center gap-3">
        <span className="grid h-[68px] w-[68px] shrink-0 place-items-center rounded-inner bg-paper">
          <Art3D name="pack-bag" size={60} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="num block truncate text-[20px] leading-7">{pkg.id}</span>
          <span className={cx('block truncate text-[13px]', pending && urgent ? 'text-amber-ink' : 'text-ink-3')}>
            {pending && urgent ? deadline.label : pending && due ? `${monthDay(due)}前归还` : `${pkgTypeName(pkg.type)} ${pkg.size} · ${pkg.merchant}`}
          </span>
        </span>
        <PkgPill status={pkg.status} />
      </Link>

      <div className="mt-4">
        <ReturnProgress step={returnStep(pkg)} />
      </div>

      <Btn size="md" to={`/packages/${pkg.id}/tracking`} className="mt-4">
        查看进度
      </Btn>
    </Card>
  )
}

export function Home() {
  const [assistantOpen, setAssistantOpen] = useState(false)
  const user = useStore((s) => s.user)
  const packages = useStore((s) => s.packages)
  const unread = useStore((s) => s.notices.filter((x) => !x.read).length)
  const returns = useStore((s) => s.returns)
  const favorites = useStore((s) => s.favorites)
  const ledger = useStore((s) => s.ledger)
  const seededAt = useStore((s) => s.seededAt)
  const focus = focusPackage(packages)
  const recentActivities = tasksOf({ returns, favorites, ledger, seededAt }).filter((task) => task.kind === 'season' || task.id === 'weekly-1').slice(0, 2)

  return (
    <Page>
      <Scroll className="px-5 pb-4">
        <header className="flex items-center justify-between pt-2">
          {/* 用户点名：点首页的 Logo 回到 App 最开始的主页面（身份选择） */}
          <Link to="/identity" aria-label="续途，返回身份选择" className="-m-1 inline-flex rounded-full p-1">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <IconBtn label={`消息通知，${unread} 条未读`} to="/notifications">
              <Bell size={20} strokeWidth={1.6} />
              {unread > 0 && <span className="absolute -top-0.5 -right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-leaf px-1 text-[10px] font-medium text-white">{unread}</span>}
            </IconBtn>
            <Link to="/profile" aria-label="个人中心">
              <Avatar name={user.name} />
            </Link>
          </div>
        </header>

        <div className="mt-5 flex items-center gap-3">
          <Link to="/map/search" className="flex h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-card px-5 text-[14px] text-ink-3 shadow-card">
            <Search size={20} strokeWidth={1.6} />
            <span className="truncate">搜索网点、小区或商圈</span>
          </Link>
          <IconBtn label="语音助手" tone="forest" onClick={() => setAssistantOpen(true)} className="h-14 w-14">
            <Mic size={22} strokeWidth={1.7} />
          </IconBtn>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <Card to="/scan" className="relative h-[148px] overflow-hidden p-4">
            <div className="text-[18px] leading-[1.15] font-medium">
              扫码
              <br />
              归还
            </div>
            <div className="mt-1 text-[12px] text-ink-3">扫包装码开始</div>
            <Art3D name="return" size={86} className="absolute -right-1 -bottom-1" />
          </Card>
          <Card to="/deposit" className="relative h-[148px] overflow-hidden p-4">
            <div className="text-[18px] leading-[1.15] font-medium">
              押金
              <br />
              与免押
            </div>
            <div className="mt-1 text-[12px] text-ink-3">进度与资格</div>
            <Art3D name="wallet" size={90} className="absolute right-1 -bottom-1" />
          </Card>
        </div>

        <SectionHead title="归还进度" action="全部包装" to="/packages" className="mt-5 mb-2" />
        {focus ? (
          <FocusPackage pkg={focus} />
        ) : (
          <Card>
            <Empty icon={<PackageCheck size={26} strokeWidth={1.5} />} title="没有待归还的包装" hint="下次收到循环包装时，扫码即可开始归还。" />
          </Card>
        )}

        <SectionHead title="最近活动" action="全部活动" to="/community" className="mt-2 mb-2" />
        <div className="space-y-3">
          {recentActivities.map((task) => (
            <Card key={task.id} to={`/challenge/${task.id}`} className="flex min-h-[96px] items-center gap-4 p-4">
              <span className={cx('grid h-16 w-16 shrink-0 place-items-center rounded-inner', task.kind === 'season' ? 'bg-forest' : 'bg-leaf-soft')}>
                <Art3D name={task.kind === 'season' ? 'gift' : 'coins'} size={50} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[11px] text-ink-3">{task.kind === 'season' ? '限时环保活动' : '每周环保挑战'} · {task.progress}/{task.goal}</span>
                <span className="mt-0.5 block truncate text-[16px] font-medium">{task.title}</span>
                <span className="mt-1 flex items-center gap-1 truncate text-[12px] text-ink-3">
                  <Clock3 size={13} strokeWidth={1.7} />
                  {task.desc}
                </span>
              </span>
              <Pill tone={task.claimed ? 'gray' : 'dark'} className="h-8 px-3">{task.claimed ? '已领取' : `+${task.reward}`}</Pill>
            </Card>
          ))}
        </div>
      </Scroll>

      <Sheet open={assistantOpen} onClose={() => setAssistantOpen(false)}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[20px] font-medium">语音助手</h2>
          <DemoTag>演示功能</DemoTag>
        </div>
        <p className="mt-2 text-[13px] leading-5 text-ink-2">用中文快速找到常用功能。第一版不会录音，也不会上传对话内容。</p>
        <div className="mt-5 rounded-card bg-mist px-4">
          <Link to="/map" className="flex min-h-14 items-center gap-3 border-b border-line py-3">
            <MapPin size={19} strokeWidth={1.6} />
            <span className="flex-1 text-[14px]">帮我找附近可用网点</span>
          </Link>
          <Link to="/scan" className="flex min-h-14 items-center gap-3 border-b border-line py-3">
            <ScanLine size={19} strokeWidth={1.6} />
            <span className="flex-1 text-[14px]">怎么归还循环包装</span>
          </Link>
          <Link to="/deposit" className="flex min-h-14 items-center gap-3 py-3">
            <WalletCards size={19} strokeWidth={1.6} />
            <span className="flex-1 text-[14px]">查看押金退款进度</span>
          </Link>
        </div>
      </Sheet>
    </Page>
  )
}

const NOTICE_ICON: Record<Notice['kind'], typeof Bell> = { return: PackageCheck, points: Coins, activity: Megaphone, coupon: Ticket, deposit: WalletCards, system: Settings2 }

export function Notifications() {
  const notices = useStore((s) => s.notices)
  const markRead = useStore((s) => s.markRead)
  const markAll = useStore((s) => s.markAllRead)
  const nav = useNavigate()
  const unread = notices.some((x) => !x.read)
  return (
    <Page>
      <TopBar
        title="消息通知"
        right={
          unread ? (
            <IconBtn label="全部标为已读" onClick={markAll}>
              <CheckCheck size={20} strokeWidth={1.6} />
            </IconBtn>
          ) : undefined
        }
      />
      <Scroll className="px-5 pb-6">
        {notices.length === 0 ? (
          <Empty icon={<Bell size={26} strokeWidth={1.5} />} title="暂无消息" />
        ) : (
          <Card className="divide-y divide-line px-4">
            {notices.map((x) => {
              const Icon = NOTICE_ICON[x.kind]
              return (
                <button
                  key={x.id}
                  type="button"
                  className="flex w-full items-start gap-3 py-4 text-left"
                  onClick={() => {
                    markRead(x.id)
                    if (x.to) nav(x.to)
                  }}
                >
                  <Thumb tone={x.read ? 'mist' : 'leaf'} size={44}>
                    <Icon size={19} strokeWidth={1.6} />
                  </Thumb>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className={cx('truncate text-[15px]', !x.read && 'font-medium')}>{x.title}</span>
                      {!x.read && <span className="h-2 w-2 shrink-0 rounded-full bg-leaf" aria-label="未读" />}
                    </span>
                    <span className="mt-1 block text-[13px] leading-5 text-ink-2">{x.body}</span>
                    <span className="mt-1 block text-[12px] text-ink-3">{ago(x.at)}</span>
                  </span>
                </button>
              )
            })}
          </Card>
        )}
      </Scroll>
    </Page>
  )
}
