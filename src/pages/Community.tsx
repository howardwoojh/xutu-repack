import { useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Check, ChevronRight, Copy, Flame, Share2, Timer, Trophy, UserPlus, Users } from 'lucide-react'
import { Avatar } from '../components/bits'
import { Ring } from '../components/charts'
import { Btn, Card, cx, DemoTag, Field, Footer, Meter, Page, Pill, Row, Scroll, SectionHead, Segmented, Steps, Thumb, toast, TopBar } from '../components/ui'
import { CITIES, COMMUNITY_BOARD, INVITEES, TEAM } from '../data/platform'
import { date, n } from '../lib/format'
import { DAY, POINTS } from '../lib/rules'
import { tasksOf, teamMine, useStore, useSummary, type Task } from '../store/useStore'

function daysLeft(endsAt?: number) {
  if (!endsAt) return null
  return Math.max(0, Math.ceil((endsAt - Date.now()) / DAY))
}

function ClaimBtn({ task, size = 'sm' }: { task: Task; size?: 'sm' | 'lg' }) {
  const claim = useStore((s) => s.claimTask)
  const done = task.progress >= task.goal
  if (task.claimed) return size === 'lg' ? <Btn disabled>奖励已领取</Btn> : <Pill tone="gray"><Check size={12} strokeWidth={2.5} /> 已领取</Pill>
  const onClick = () => {
    const res = claim(task.id)
    toast(res.ok ? `已领取 ${res.points} 积分` : res.reason === 'duplicate' ? '该奖励已领取过' : '还没有达成目标')
  }
  if (size === 'lg')
    return (
      <Btn disabled={!done} onClick={onClick}>
        {done ? `领取 ${task.reward} 积分` : `还差 ${task.goal - task.progress} 件达成`}
      </Btn>
    )
  return done ? (
    <Btn size="sm" onClick={onClick}>
      领取 +{task.reward}
    </Btn>
  ) : (
    <Pill tone="outline">+{task.reward}</Pill>
  )
}

function TaskCard({ task }: { task: Task }) {
  const left = daysLeft(task.endsAt)
  return (
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-medium">{task.title}</div>
          <div className="mt-0.5 text-[12px] text-ink-3">
            {task.desc}
            {left != null && ` · 剩 ${left} 天`}
          </div>
        </div>
        <ClaimBtn task={task} />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex-1">
          <Meter value={task.progress} max={task.goal} />
        </div>
        <span className="tnum text-[12px] text-ink-2">
          {task.progress}/{task.goal}
        </span>
      </div>
    </Card>
  )
}

export function Community() {
  const state = useStore()
  const sum = useSummary()
  const tasks = tasksOf(state)
  const weekly = tasks.filter((t) => t.kind === 'weekly' || t.kind === 'once')
  const season = tasks.find((t) => t.kind === 'season')!
  const team = tasks.find((t) => t.kind === 'team')!
  const streak = sum.streak.weeks
  const reached = POINTS.streak.filter((m) => streak >= m.weeks).length
  const nextM = POINTS.streak.find((m) => m.weeks > streak)
  const myRank = [...COMMUNITY_BOARD].sort((a, b) => b.returns - a.returns).findIndex((c) => c.name === state.user.community) + 1

  return (
    <Page>
      <TopBar title="社区环保活动" />
      <Scroll className="space-y-4 px-5 pb-6">
        {/* streak */}
        <Card tone="forest" className="p-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[13px] text-on-forest-2">
              <Flame size={16} strokeWidth={1.6} /> 连续归还
            </span>
            <Pill tone="dark">每周至少 1 件</Pill>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="num text-[52px] leading-none">{streak}</span>
            <span className="text-[14px] text-on-forest-2">周</span>
          </div>
          <div className="mt-5">
            <Steps total={POINTS.streak.length} current={reached} tone="dark" labels={POINTS.streak.map((m) => `${m.weeks} 周 +${m.points}`)} />
          </div>
          <p className="mt-4 text-[13px] text-on-forest-2">{nextM ? `再坚持 ${nextM.weeks - streak} 周，额外获得 ${nextM.points} 积分。达成时自动到账。` : '已达成全部连续归还节点。'}</p>
        </Card>

        <SectionHead title="每周环保挑战" className="pt-2" />
        <div className="space-y-3">
          {weekly.map((t) => (
            <TaskCard key={t.id} task={t} />
          ))}
        </div>

        <SectionHead title="限时积分活动" className="pt-2" />
        <Card to="/challenge/season" className="p-5">
          <div className="flex items-center justify-between">
            <Pill tone="forest">
              <Timer size={12} /> 剩 {daysLeft(season.endsAt)} 天
            </Pill>
            <Pill tone={season.claimed ? 'gray' : 'leaf'}>{season.claimed ? '已领取' : `+${season.reward}`}</Pill>
          </div>
          <div className="mt-3 text-[20px] font-normal">{season.title}</div>
          <div className="mt-1 text-[13px] text-ink-2">{season.desc}，额外获得 {season.reward} 积分。</div>
          <div className="mt-4 flex items-center gap-3">
            <div className="flex-1">
              <Meter value={season.progress} max={season.goal} />
            </div>
            <span className="tnum text-[12px] text-ink-2">
              {season.progress}/{season.goal}
            </span>
          </div>
        </Card>

        <SectionHead title="一起参与" className="pt-2" />
        <Card className="divide-y divide-line px-4">
          <Row to="/team" chevron thumb={<Thumb tone="leaf"><Users size={20} strokeWidth={1.6} /></Thumb>} title="团队环保挑战" sub={`${team.title} · ${team.progress}/${team.goal} 件`} />
          <Row to="/leaderboard" chevron thumb={<Thumb tone="leaf"><Trophy size={20} strokeWidth={1.6} /></Thumb>} title="小区与城市排行榜" sub={`${state.user.community} 本月第 ${myRank} 名`} />
          <Row to="/invite" chevron thumb={<Thumb tone="leaf"><UserPlus size={20} strokeWidth={1.6} /></Thumb>} title="邀请好友" sub={`好友首次归还后，双方各得 ${POINTS.invite} 积分`} />
        </Card>
      </Scroll>
    </Page>
  )
}

export function ChallengeDetail() {
  const { id } = useParams()
  const state = useStore()
  const task = tasksOf(state).find((t) => t.id === id)
  if (!task) return <Navigate to="/community" replace />
  if (task.kind === 'team') return <Navigate to="/team" replace />
  const left = daysLeft(task.endsAt)
  const kind = { weekly: '每周环保挑战', once: '新手任务', season: '限时积分活动', team: '团队挑战' }[task.kind]
  const rules =
    task.id === 'fav-1'
      ? ['在任一网点详情页点击右上角的心形即可收藏', '仅可完成一次', '达成后手动领取奖励']
      : ['只统计系统核验通过的归还，以网点确认时间为准', task.kind === 'weekly' ? '每周一 00:00 重置进度，每期奖励只能领取一次' : '活动期内达成一次，奖励只能领取一次', '达成后在本页手动领取，逾期未领视为放弃']
  return (
    <Page>
      <TopBar title={kind} />
      <Scroll className="space-y-4 px-5 pb-4">
        <Card tone="forest" className="p-5">
          <div className="flex items-center justify-between">
            <Pill tone="dark">{kind}</Pill>
            {left != null && (
              <span className="flex items-center gap-1 text-[12px] text-on-forest-2">
                <Timer size={13} /> 剩 {left} 天
              </span>
            )}
          </div>
          <h1 className="mt-4 text-[28px] leading-9 font-normal tracking-tight">{task.title}</h1>
          <p className="mt-1 text-[14px] text-on-forest-2">{task.desc}</p>
          <div className="mt-6 flex items-end justify-between">
            <div>
              <div className="text-[12px] text-on-forest-2">进度</div>
              <div className="num mt-1 text-[36px] leading-none">
                {task.progress}
                <span className="text-[18px] text-on-forest-2"> / {task.goal}</span>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[12px] text-on-forest-2">奖励</div>
              <div className="num mt-1 text-[36px] leading-none text-sprout">+{task.reward}</div>
            </div>
          </div>
          <div className="mt-5">
            <Meter value={task.progress} max={task.goal} dark />
          </div>
        </Card>

        <Card className="p-5">
          <h2 className="text-[15px] font-medium">活动规则</h2>
          <ul className="mt-3 space-y-2">
            {rules.map((r) => (
              <li key={r} className="flex gap-2 text-[14px] leading-6 text-ink-2">
                <span className="mt-[11px] h-1 w-1 shrink-0 rounded-full bg-ink-3" /> {r}
              </li>
            ))}
          </ul>
          {task.endsAt && (
            <div className="mt-4 border-t border-line pt-4">
              <Field label="截止时间">{date(task.endsAt - 1)}</Field>
            </div>
          )}
        </Card>
      </Scroll>
      <Footer>
        <ClaimBtn task={task} size="lg" />
        {task.progress < task.goal && task.id !== 'fav-1' && (
          <Btn variant="ghost" size="md" className="mt-2" to="/scan">
            去归还包装
          </Btn>
        )}
        {task.progress < task.goal && task.id === 'fav-1' && (
          <Btn variant="ghost" size="md" className="mt-2" to="/map">
            去收藏网点
          </Btn>
        )}
      </Footer>
    </Page>
  )
}

export function Leaderboard() {
  const user = useStore((s) => s.user)
  const returns = useStore((s) => s.returns)
  const [tab, setTab] = useState<'community' | 'city'>('community')
  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
  const mine = returns.filter((r) => r.at >= monthStart).length

  const rows =
    tab === 'community'
      ? [...COMMUNITY_BOARD].sort((a, b) => b.returns - a.returns).map((c) => ({ name: c.name, value: c.returns, sub: `${n(c.households)} 户`, me: c.name === user.community }))
      : [...CITIES].sort((a, b) => b.returns - a.returns).map((c) => ({ name: c.city, value: c.returns, sub: `归还率 ${Math.round(c.rate * 100)}%`, me: c.city === user.city }))
  const max = rows[0].value
  const myIdx = rows.findIndex((r) => r.me)

  return (
    <Page>
      <TopBar title="排行榜" />
      <div className="shrink-0 px-5 pb-3">
        <Segmented
          items={[
            { id: 'community', label: '小区榜 · 本月' },
            { id: 'city', label: '城市榜 · 累计' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      <Scroll className="px-5 pb-4">
        <div className="mb-3 flex items-center justify-between px-1 text-[13px] text-ink-3">
          <span>{tab === 'community' ? `${user.city}的小区，按本月回收件数` : '按累计回收件数'}</span>
          <DemoTag />
        </div>
        <Card className="divide-y divide-line px-4">
          {rows.map((r, i) => (
            <div key={r.name} className={cx('flex items-center gap-3 py-3.5', r.me && '-mx-4 bg-leaf-soft/60 px-4')}>
              <span className={cx('grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px]', i < 3 ? 'bg-forest text-on-forest' : 'bg-mist text-ink-2')}>{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={cx('truncate text-[15px]', r.me && 'font-medium')}>{r.name}</span>
                  {r.me && <Pill tone="forest" className="h-5 px-2 text-[10px]">我的{tab === 'community' ? '小区' : '城市'}</Pill>}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="h-1.5 rounded-full bg-leaf" style={{ width: `${(r.value / max) * 60}%` }} />
                  <span className="text-[11px] text-ink-3">{r.sub}</span>
                </div>
              </div>
              <span className="tnum shrink-0 text-[15px]">{n(r.value)}</span>
            </div>
          ))}
        </Card>
      </Scroll>
      <Footer className="border-t border-line bg-card">
        <div className="flex items-center gap-3">
          <Avatar name={user.name} />
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium">
              {tab === 'community' ? user.community : user.city} · 第 {myIdx + 1} 名
            </div>
            <div className="text-[12px] text-ink-3">我本月贡献 {mine} 件</div>
          </div>
          <Btn size="sm" to="/scan">
            去归还
          </Btn>
        </div>
      </Footer>
    </Page>
  )
}

export function Invite() {
  const user = useStore((s) => s.user)
  const invited = useStore((s) => s.invited)
  const credit = useStore((s) => s.creditInvite)
  const code = `RP${user.phone.slice(-4)}LX`
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      toast('邀请码已复制')
    } catch {
      toast(`邀请码：${code}`)
    }
  }
  return (
    <Page>
      <TopBar title="邀请好友" />
      <Scroll className="space-y-4 px-5 pb-6">
        <Card tone="forest" className="p-5">
          <div className="text-[13px] text-on-forest-2">好友完成首次归还后</div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-[16px]">双方各得</span>
            <span className="num text-[52px] leading-none text-sprout">{POINTS.invite}</span>
            <span className="text-[14px] text-on-forest-2">积分</span>
          </div>
          <div className="mt-6 flex items-center justify-between rounded-inner bg-forest-2 px-4 py-3">
            <div>
              <div className="text-[11px] text-on-forest-2">我的邀请码</div>
              <div className="num mt-0.5 text-[22px] tracking-wider">{code}</div>
            </div>
            <button type="button" onClick={copy} aria-label="复制邀请码" className="grid h-11 w-11 place-items-center rounded-full bg-on-forest text-forest">
              <Copy size={18} strokeWidth={1.75} />
            </button>
          </div>
          <Btn variant="onDark" className="mt-4" onClick={() => toast('原型不调用系统分享。可复制邀请码发给好友。')}>
            <Share2 size={18} strokeWidth={1.75} /> 分享给好友
          </Btn>
        </Card>

        <Card className="p-5">
          <h2 className="text-[15px] font-medium">为什么是「首次归还后」才发放</h2>
          <p className="mt-2 text-[14px] leading-6 text-ink-2">只注册不归还不产生奖励，这样积分始终对应真实发生的循环，也避免了刷邀请。每位好友只结算一次。</p>
        </Card>

        <section>
          <h2 className="mb-3 flex items-center gap-2 px-1 text-[17px] font-medium">
            我邀请的好友 <DemoTag />
          </h2>
          <Card className="divide-y divide-line px-4">
            {INVITEES.map((f) => {
              const done = invited.includes(f.id)
              return (
                <div key={f.id} className="flex items-center gap-3 py-3.5">
                  <Avatar name={f.name} tone="mist" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[15px]">{f.name}</div>
                    <div className="text-[12px] text-ink-3">
                      {f.joinedDaysAgo} 天前加入 · {done ? '已完成首次归还' : '尚未归还'}
                    </div>
                  </div>
                  {done ? (
                    <Pill tone="leaf">+{POINTS.invite} 已到账</Pill>
                  ) : (
                    <Btn
                      size="sm"
                      variant="secondary"
                      onClick={() => toast(credit(f.id) ? `${f.name}完成首次归还，${POINTS.invite} 积分已到账` : '该好友的奖励已发放过')}
                    >
                      模拟其首次归还
                    </Btn>
                  )}
                </div>
              )
            })}
          </Card>
        </section>
      </Scroll>
    </Page>
  )
}

export function Team() {
  const state = useStore()
  const task = tasksOf(state).find((t) => t.kind === 'team')!
  const mine = teamMine(state)
  const members = [...TEAM.members, { name: `${state.user.name}（我）`, returns: mine }].sort((a, b) => b.returns - a.returns)
  const left = daysLeft(task.endsAt)
  return (
    <Page>
      <TopBar title="团队环保挑战" />
      <Scroll className="space-y-4 px-5 pb-4">
        <Card className="p-5">
          <div className="flex items-center gap-5">
            <Ring value={task.progress} max={task.goal} size={124} label={`团队进度 ${task.progress} / ${task.goal} 件`}>
              <div>
                <div className="num text-[32px] leading-none">{task.progress}</div>
                <div className="mt-1 text-[11px] text-ink-3">/ {task.goal} 件</div>
              </div>
            </Ring>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Pill tone="outline">
                  <Timer size={12} /> 剩 {left} 天
                </Pill>
                <DemoTag />
              </div>
              <h1 className="mt-2 text-[19px] leading-6 font-medium">{TEAM.name}</h1>
              <p className="mt-1 text-[13px] leading-5 text-ink-2">
                全队合计归还 {task.goal} 件，每位成员获得 {task.reward} 积分。
              </p>
            </div>
          </div>
        </Card>

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">成员贡献</h2>
          <Card className="divide-y divide-line px-4">
            {members.map((m, i) => (
              <div key={m.name} className="flex items-center gap-3 py-3.5">
                <span className="tnum w-4 text-[13px] text-ink-3">{i + 1}</span>
                <Avatar name={m.name} tone={m.name.includes('我') ? 'leaf' : 'mist'} size={40} />
                <span className={cx('min-w-0 flex-1 truncate text-[15px]', m.name.includes('我') && 'font-medium')}>{m.name}</span>
                <span className="tnum text-[15px]">{m.returns} 件</span>
              </div>
            ))}
          </Card>
        </section>

        <Card onClick={() => toast('原型不调用系统分享')} className="flex items-center gap-3 p-4">
          <Thumb tone="leaf">
            <UserPlus size={20} strokeWidth={1.6} />
          </Thumb>
          <span className="flex-1 text-[15px]">邀请邻居加入小队</span>
          <ChevronRight size={18} className="text-ink-3" />
        </Card>
      </Scroll>
      <Footer>
        <ClaimBtn task={task} size="lg" />
      </Footer>
    </Page>
  )
}
