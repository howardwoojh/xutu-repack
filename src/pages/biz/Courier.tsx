// 快递公司端四个一级 Tab：任务、扫码、网点、数据
import { Fragment, useRef, useState } from 'react'
import { Check, ChevronDown, ChevronRight, ScanLine, Truck } from 'lucide-react'
import { Art3D } from '../../components/art'
import { cx, toast } from '../../components/ui'
import { assetUrl } from '../../lib/assets'
import { BATCHES, LAST_WEEK, THIS_WEEK, TODAY_BASE } from '../../biz/data'
import {
  QC_DECISIONS,
  RATE,
  SCAN_ACTIONS,
  SIZES,
  STAGE_FOR,
  occLevel,
  qcAdvice,
  settle,
  settleAll,
  taskBags,
  taskEstimate,
  taskSummary,
  yuan,
  type BagStage,
  type DayStat,
  type OccLevel,
  type QcDecision,
  type ScanBag,
  type TaskStatus,
} from '../../biz/rules'
import { useBiz, type Result, type StationFilter } from '../../biz/store'
import { Bar, Button, Demo, Mono, Note, Panel, StatusIcon, Switch, Tabs, Title, type Tone } from './kit'

type Go = (tab: string) => void
const say = (r: Result) => toast(r.ok ? r.msg : r.reason)

/* ============ 任务 ============ */

const TASK_TONE: Record<TaskStatus, Tone> = { 待接单: 'amber', 已接单: 'blue', 已取袋: 'teal' }
const TASK_LABEL: Record<TaskStatus, string> = { 待接单: '待接单', 已接单: '进行中', 已取袋: '已完成' }
/** 状态胶囊上写的英文词（用户点名：快递公司端的提示词放英文）。中文名仍在 aria-label 和 title 里。 */
const EN: Record<string, string> = {
  待接单: 'Pending',
  进行中: 'In progress',
  已完成: 'Done',
  待收: 'To collect',
  已收袋: 'Collected',
  已入库: 'In stock',
  可投放: 'Ready',
  维修中: 'Repairing',
  已退役: 'Retired',
  良好: 'Good',
  需维修: 'Repair',
  应退役: 'Retire',
  正常: 'Normal',
  告警: 'Warning',
  已满: 'Full',
  清洁中: 'Cleaning',
}

/** 任务走到哪一步：已派单 → 已接单 → 已取袋。接单之后、取袋之前，小货车停在后半段上。 */
function TaskSteps({ status }: { status: TaskStatus }) {
  const idx = status === '待接单' ? 0 : status === '已接单' ? 1 : 2
  const steps = ['已派单', '已接单', '已取袋']
  return (
    <div className="mt-3" role="img" aria-label={`任务进度：${TASK_LABEL[status]}`}>
      <div className="flex items-center">
        {steps.map((label, i) => (
          <Fragment key={label}>
            {i > 0 && (
              <span className={cx('relative mx-1.5 h-0 flex-1 border-t-2', idx >= i ? 'border-xt' : 'border-dashed border-ink-3/50')}>
                {idx === 1 && i === 2 && <Truck size={18} strokeWidth={1.75} className="absolute -top-[10px] left-1/2 -translate-x-1/2 bg-xt-bg px-0.5 text-ink box-content" />}
              </span>
            )}
            <span className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full', i <= idx ? 'bg-xt text-white' : 'border-[1.5px] border-ink-3/60 bg-white')}>
              {i <= idx ? <Check size={13} strokeWidth={2.75} /> : <span className="h-1.5 w-1.5 rounded-full bg-ink-3/60" />}
            </span>
          </Fragment>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[12px]">
        {steps.map((label, i) => (
          <span key={label} className={i <= idx ? 'font-medium text-ink' : 'text-ink-2'}>
            {label}
          </span>
        ))}
      </div>
    </div>
  )
}

export function CourierTasks({ go }: { go: Go }) {
  const tasks = useBiz((s) => s.tasks)
  const accept = useBiz((s) => s.acceptTask)
  const complete = useBiz((s) => s.completeTask)
  const [picked, setPicked] = useState<string | null>(null)
  const card = useRef<HTMLDivElement>(null)
  const sum = taskSummary(tasks)
  const list = tasks
  // 大卡片上的当前任务：用户点选的那一条；没点选时先看进行中的，再看待接单的
  const current = list.find((t) => t.id === picked) ?? list.find((t) => t.status === '已接单') ?? list.find((t) => t.status === '待接单') ?? list[0]
  const rest = list.filter((t) => t !== current)
  const n = current ? taskBags(current) : 0

  const pick = (id: string) => {
    setPicked(id)
    requestAnimationFrame(() => card.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }

  return (
    <div className="space-y-3 p-4">
      {/* 侧面的大货车铺满整行，车头从右边出画；用背景图裁切，不会把页面撑出横向滚动 */}
      <div aria-hidden className="-mx-4 h-[224px] bg-no-repeat" style={{ backgroundImage: `url(${assetUrl('3d/truck-side.webp')})`, backgroundSize: 'auto 252px', backgroundPosition: 'left -30px top -13px' }} />

      {current ? (
        <div ref={card}>
          <Panel className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[12px] text-ink-2">
                  任务编号 <Demo />
                </div>
                <Mono className="mt-0.5 block text-[20px] leading-7 font-semibold text-ink">{current.id}</Mono>
              </div>
              <StatusIcon tone={TASK_TONE[current.status]} label={TASK_LABEL[current.status]} en={EN[TASK_LABEL[current.status]]} />
            </div>

            <div className="my-2.5 border-t border-dashed border-xt-line" />

            <div className="rounded-xl bg-xt-bg p-3">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-[12px] text-ink-2">取件点</div>
                  <div className="mt-0.5 truncate text-[15px] font-semibold">{current.place}</div>
                  <div className="truncate text-[12px] text-ink-2">{current.addr}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-[12px] text-ink-2">时间窗</div>
                  <div className="tnum mt-0.5 text-[15px] font-semibold">{current.window}</div>
                </div>
              </div>
              <div className="mt-3 flex items-start justify-between gap-4">
                <div>
                  <div className="text-[12px] text-ink-2">待取</div>
                  <div className="tnum mt-0.5 text-[15px] font-semibold">
                    {n} 件
                    <span className="ml-1.5 text-[12px] font-normal text-ink-2">
                      {SIZES.filter((s) => current.bags[s] > 0)
                        .map((s) => `${s} ${current.bags[s]}`)
                        .join(' · ')}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[12px] text-ink-2">预估收益 · 模拟金额</div>
                  <div className="tnum mt-0.5 text-[15px] font-semibold">{yuan(taskEstimate(current))}</div>
                </div>
              </div>
              <TaskSteps status={current.status} />
            </div>

            {/* 今天整体做到哪了：一格代表一个任务 */}
            <div className="mt-3.5 flex items-baseline justify-between gap-3 text-[13px]">
              <span className="text-ink-2">今日任务</span>
              <span className="tnum font-semibold">
                已完成 {sum.done} / {sum.total}
              </span>
            </div>
            <div className="mt-2 flex gap-1" role="progressbar" aria-label="今日任务完成进度" aria-valuenow={sum.done} aria-valuemin={0} aria-valuemax={sum.total}>
              {tasks.map((t, i) => (
                <span key={t.id} className={cx('h-2 flex-1 rounded-full', i < sum.done ? 'bg-xt' : 'bg-xt-fill')} />
              ))}
            </div>

            <div className="mt-3.5 flex gap-2.5">
              <Button variant="secondary" className="min-w-0 flex-1 px-2" onClick={() => go('scan')}>
                <ScanLine size={17} strokeWidth={1.75} />
                扫码收袋
              </Button>
              {current.status === '待接单' && (
                <Button className="min-w-0 flex-1 px-2" onClick={() => say(accept(current.id))}>
                  接单并入路线
                </Button>
              )}
              {current.status === '已接单' && (
                <Button className="min-w-0 flex-1 px-2" onClick={() => (say(complete(current.id)), setPicked(null))}>
                  确认取袋 {n} 件
                </Button>
              )}
              {current.status === '已取袋' && (
                <div className="flex h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-xt-ok-soft text-[14px] font-medium text-xt-ok">
                  <Check size={16} strokeWidth={2.25} />
                  已取袋
                </div>
              )}
            </div>
          </Panel>
        </div>
      ) : (
        <Panel className="px-6 py-12 text-center">
          <p className="text-[14px] font-medium">今天没有任务</p>
        </Panel>
      )}

      {rest.length > 0 && (
        <>
          <Title className="pt-1">其他任务</Title>
          <Panel className="divide-y divide-xt-line">
            {rest.map((t) => (
              <button key={t.id} type="button" onClick={() => pick(t.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-medium">{t.place}</span>
                  <span className="tnum mt-0.5 block text-[12px] text-ink-2">
                    {taskBags(t)} 件 · {t.window}
                  </span>
                </span>
                <StatusIcon size="sm" tone={TASK_TONE[t.status]} label={TASK_LABEL[t.status]} en={EN[TASK_LABEL[t.status]]} />
                <ChevronRight size={17} strokeWidth={1.75} className="shrink-0 text-ink-3" />
              </button>
            ))}
          </Panel>
        </>
      )}
    </div>
  )
}

/* ============ 扫码 ============ */

const STAGE_TONE: Record<BagStage, Tone> = { 待收: 'amber', 已收袋: 'blue', 已入库: 'blue', 可投放: 'teal', 维修中: 'amber', 已退役: 'gray' }
const GRADE_TONE = { 良好: 'teal', 需维修: 'amber', 应退役: 'red' } as const
const DECISION_VARIANT: Record<QcDecision, 'primary' | 'secondary' | 'danger'> = { 继续投放: 'primary', 转维修: 'secondary', 退役: 'danger' }

function BagResult({ bag }: { bag: ScanBag }) {
  const action = useBiz((s) => s.scanAction)
  const confirm = useBiz((s) => s.confirmScan)
  const advice = qcAdvice(bag)
  const tone = GRADE_TONE[advice.grade]
  const blocked = QC_DECISIONS.filter((d) => !advice.allowed[d])

  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Mono className="block truncate text-[17px] font-semibold">{bag.id}</Mono>
          <div className="mt-0.5 text-[12px] text-ink-2">
            {bag.size} 码 · 来自{bag.from}
          </div>
        </div>
        <StatusIcon tone={STAGE_TONE[bag.stage]} label={`当前环节：${bag.stage}`} en={EN[bag.stage]} />
      </div>

      <div className="mt-4 rounded-xl bg-xt-bg p-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="text-[12px] text-ink-2">袋体健康分</div>
            <div className="tnum mt-1 flex items-baseline gap-1">
              <span className="text-[32px] leading-none font-semibold tracking-tight">{advice.score}</span>
              <span className="text-[12px] text-ink-2">/ 100</span>
            </div>
          </div>
          <StatusIcon size="sm" tone={tone} label={advice.grade} en={EN[advice.grade]} />
        </div>
        <div className="mt-3">
          <Bar value={advice.score} max={100} tone={tone} label="袋体健康分" />
        </div>
        <ul className="tnum mt-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[12px] text-ink-2">
          <li>
            循环 {bag.cycles} / {bag.life} 次
          </li>
          <li>轻微磨损 {bag.scuffs} 处</li>
          <li className={cx(!bag.zipperOk && 'font-medium text-xt-bad')}>拉链{bag.zipperOk ? '正常' : '损坏'}</li>
          <li className={cx(!bag.sealOk && 'font-medium text-xt-bad')}>封口{bag.sealOk ? '正常' : '损坏'}</li>
          <li className={cx(bag.stained && 'font-medium text-xt-warn-ink')}>{bag.stained ? '有污渍' : '无污渍'}</li>
        </ul>
      </div>

      {action !== '质检' && (
        <Button className="mt-3 w-full" onClick={() => say(confirm())}>
          确认{action}
        </Button>
      )}

      <div className="mt-4">
        <div className="flex items-center justify-between gap-3 text-[12px]">
          <span className="font-medium text-ink">质检判定</span>
          <span className="text-ink-2">{action === '质检' ? `建议：${advice.suggest}` : '入库后切到「质检」再判定'}</span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {QC_DECISIONS.map((d) => (
            <Button key={d} size="sm" variant={DECISION_VARIANT[d]} disabled={action !== '质检' || !advice.allowed[d]} onClick={() => say(confirm(d))} className="px-0">
              {d}
            </Button>
          ))}
        </div>
        {action === '质检' && blocked.length > 0 && <p className="mt-2 text-[12px] text-ink-2">{blocked.map((d) => `不能${d}：${advice.why[d]}`).join('；')}</p>}
      </div>
    </Panel>
  )
}

export function CourierScan() {
  const action = useBiz((s) => s.scanAction)
  const bags = useBiz((s) => s.bags)
  const scannedId = useBiz((s) => s.scanned)
  const log = useBiz((s) => s.scanLog)
  const setAction = useBiz((s) => s.setScanAction)
  const scan = useBiz((s) => s.scan)
  const bag = bags.find((b) => b.id === scannedId)
  const queue = (a: (typeof SCAN_ACTIONS)[number]) => bags.filter((b) => b.stage === STAGE_FOR[a]).length

  return (
    <div className="space-y-3 p-4">
      <Tabs label="扫码动作" items={SCAN_ACTIONS.map((a) => ({ id: a, label: a, count: queue(a) }))} value={action} onChange={setAction} />

      {/* 模拟扫码框 */}
      <div className="relative h-[232px] overflow-hidden rounded-2xl bg-ink">
        {['top-5 left-5 border-t-2 border-l-2 rounded-tl-xl', 'top-5 right-5 border-t-2 border-r-2 rounded-tr-xl', 'bottom-14 left-5 border-b-2 border-l-2 rounded-bl-xl', 'bottom-14 right-5 border-b-2 border-r-2 rounded-br-xl'].map(
          (c) => (
            <span key={c} className={cx('absolute h-7 w-7 border-white/80', c)} aria-hidden />
          ),
        )}
        {/* 取景框里是用户自己的包装设计（深蓝翻盖循环袋 `deposit-bag`），抠图直接放在框里，后面不垫白底（用户点名）。
            袋子是深蓝色，框也是深色，所以在袋子后面放一圈很淡的光晕把轮廓衬出来。 */}
        {!bag && <span className="absolute top-5 left-1/2 h-[100px] w-[100px] -translate-x-1/2 rounded-full bg-white/30 blur-xl" aria-hidden />}
        {!bag && <Art3D name="deposit-bag" size={104} className="absolute top-3 left-1/2 -translate-x-1/2 brightness-125" />}
        {!bag && <span className="animate-biz-scan absolute inset-x-8 top-6 h-0.5 rounded-full bg-white opacity-90" aria-hidden />}
        <div className={cx('absolute inset-x-0 top-0 bottom-12 flex justify-center px-8 text-center text-white', bag ? 'items-center' : 'items-end pb-6')}>
          {bag ? (
            <div>
              <div className="text-[12px] text-white/75">已识别</div>
              <Mono className="mt-1 block text-[19px] font-medium">{bag.id}</Mono>
            </div>
          ) : (
            // 框里只写「扫描二维码」（用户点名，其余说明都删了）；各环节还有几只袋在上面页签的角标里
            <div className="text-[14px] text-white/85">扫描二维码</div>
          )}
        </div>
        <div className="absolute inset-x-0 bottom-0 flex h-12 items-center justify-center bg-white/10 text-[11px] text-white/80">模拟扫码 · 未调用摄像头</div>
      </div>

      <Button className="w-full" onClick={() => say(scan())}>
        <ScanLine size={16} strokeWidth={2} />
        {bag ? '扫下一只' : '模拟扫码'}
      </Button>

      {bag && <BagResult bag={bag} />}

      <Title className="pt-1">本次操作记录</Title>
      {log.length === 0 ? (
        <Panel className="px-6 py-8 text-center text-[13px] text-ink-2">还没有操作。扫码只负责识别，点确认后袋体状态才会变化。</Panel>
      ) : (
        <Panel className="divide-y divide-xt-line px-4">
          {log.slice(0, 6).map((l) => (
            <div key={l.id} className="flex items-center justify-between gap-3 py-3">
              <Mono className="truncate text-[13px] font-medium">{l.bagId}</Mono>
              <span className="shrink-0 text-[12px] text-ink-2">{l.text}</span>
            </div>
          ))}
        </Panel>
      )}
      <Note>流程：收袋 → 入库 → 质检，不能跳步。健康分按循环次数、磨损、拉链、封口和污渍计算，演示口径。</Note>
    </div>
  )
}

/* ============ 网点 ============ */

const OCC: Record<OccLevel, { tone: Tone; text: string }> = {
  ok: { tone: 'blue', text: '正常' },
  warn: { tone: 'amber', text: '告警' },
  full: { tone: 'red', text: '已满' },
}
const STATION_FILTERS: { id: StationFilter; label: string }[] = [
  { id: 'all', label: '全部' },
  { id: 'warn', label: '告警 >85%' },
  { id: 'full', label: '已满' },
]

export function CourierStations() {
  const stations = useBiz((s) => s.stations)
  const filter = useBiz((s) => s.stationFilter)
  const set = useBiz((s) => s.set)
  const dispatch = useBiz((s) => s.dispatchStation)
  const finish = useBiz((s) => s.finishDispatch)
  const toggle = useBiz((s) => s.toggleHidden)
  const match = (f: StationFilter, used: number, cap: number) => f === 'all' || occLevel(used, cap) === f
  const list = stations.filter((s) => match(filter, s.used, s.capacity))

  return (
    <div className="space-y-3 p-4">
      <Tabs
        label="容量筛选"
        items={STATION_FILTERS.map((f) => ({ id: f.id, label: f.label, count: stations.filter((s) => match(f.id, s.used, s.capacity)).length, alert: f.id === 'full' }))}
        value={filter}
        onChange={(f) => set({ stationFilter: f })}
      />

      {list.length === 0 ? (
        <Panel className="px-6 py-12 text-center">
          <p className="text-[14px] font-medium">没有{filter === 'full' ? '已满' : '告警'}的网点</p>
          <p className="mt-1 text-[12px] text-ink-2">所有网点容量都在安全范围内。</p>
        </Panel>
      ) : (
        list.map((s) => {
          const lv = OCC[occLevel(s.used, s.capacity)]
          const ratio = Math.min(1, s.used / s.capacity)
          return (
            <Panel key={s.id} className="p-4">
              <div className="flex items-center gap-3">
                <Art3D name={s.kind === '智能柜' ? 'locker' : 'station'} size={44} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15px] font-semibold">{s.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-[12px] text-ink-2">
                    {s.kind}
                    {s.hidden && <span className="font-medium text-xt-warn-ink">· 用户端已隐藏</span>}
                  </div>
                </div>
                <StatusIcon tone={lv.tone} label={lv.text} en={EN[lv.text]} />
              </div>

              <div className="tnum mt-3 flex items-baseline justify-between gap-3">
                <span className="flex items-baseline gap-1">
                  <span className="text-[26px] leading-none font-semibold tracking-tight">{Math.round(ratio * 100)}</span>
                  <span className="text-[12px] text-ink-2">% 占用</span>
                </span>
                <span className="text-[12px] text-ink-2">
                  {s.used} / {s.capacity} 只
                </span>
              </div>
              {/* 占用条上停着一个小货车标志（用户点名要的）；已经指派清运时是实心蓝色 */}
              <div className="mt-4 mb-1">
                <Bar
                  value={s.used}
                  max={s.capacity}
                  tone={lv.tone}
                  marker={0.85}
                  label={`${s.name}占用率`}
                  rider={
                    <span className={cx('grid h-[26px] w-[26px] place-items-center rounded-full border', s.dispatch ? 'border-xt bg-xt text-white' : 'border-xt-line bg-white text-xt')}>
                      <Truck size={14} strokeWidth={2} />
                    </span>
                  }
                />
              </div>

              {s.dispatch ? (
                <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-xt-soft px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-xt">
                    <Truck size={15} strokeWidth={2} className="shrink-0" />
                    <span className="truncate">{s.dispatch}</span>
                  </span>
                  <Button size="sm" variant="onBlue" onClick={() => say(finish(s.id))}>
                    模拟清运完成
                  </Button>
                </div>
              ) : (
                <Button variant={lv.tone === 'blue' ? 'secondary' : 'primary'} className="mt-3 w-full" onClick={() => say(dispatch(s.id))}>
                  <Truck size={16} strokeWidth={2} />
                  指派清运
                </Button>
              )}

              <div className="mt-3 flex items-center justify-between gap-3 border-t border-xt-line pt-3">
                <div className="min-w-0">
                  <div className="text-[14px]">暂停 C 端显示</div>
                  <div className="text-[12px] text-ink-2">{s.hidden ? '用户在地图上看不到这个网点' : '用户可以在地图上找到并归还'}</div>
                </div>
                <Switch checked={s.hidden} onChange={() => toggle(s.id)} label={`${s.name}暂停 C 端显示`} />
              </div>
            </Panel>
          )
        })
      )}
      <Note>竖线为 85% 告警线。开关只在本页演示，没有联动用户端地图的网点数据。</Note>
    </div>
  )
}

/* ============ 数据 ============ */

function DayRow({ day, live }: { day: DayStat; live?: boolean }) {
  const [open, setOpen] = useState(false)
  const s = settle(day)
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 py-3.5 text-left">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[14px] font-medium">
            {day.date}
            {live && <StatusIcon size="sm" tone="blue" label="进行中" en={EN.进行中} />}
          </div>
          <div className="tnum mt-0.5 truncate text-[12px] text-ink-2">
            回收 {day.collected} · 合格 {day.qualified} · 异常 {day.anomalies}
          </div>
        </div>
        <span className="tnum text-[15px] font-semibold">{yuan(s.total)}</span>
        <ChevronDown size={16} strokeWidth={1.75} className={cx('shrink-0 text-ink-3 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <dl className="tnum mb-3 space-y-1.5 rounded-xl bg-xt-bg px-3 py-2.5 text-[12px] text-ink-2">
          <div className="flex justify-between">
            <dt>
              基础费 {day.collected} 件 × {yuan(RATE.base)}
            </dt>
            <dd className="text-ink">{yuan(s.base)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>
              合格加成 {day.qualified} 件 × {yuan(RATE.bonus)}
            </dt>
            <dd className="text-xt-ok">+{yuan(s.bonus)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>
              异常扣减 {day.anomalies} 件 × {yuan(RATE.deduct)}
            </dt>
            <dd className={cx(s.deduct > 0 ? 'text-xt-bad' : 'text-ink')}>{yuan(-s.deduct)}</dd>
          </div>
        </dl>
      )}
    </div>
  )
}

export function CourierData({ go }: { go: Go }) {
  const extra = useBiz((s) => s.todayExtra)
  const [week, setWeek] = useState<'this' | 'last'>('this')
  const today: DayStat = { ...TODAY_BASE, collected: TODAY_BASE.collected + extra.collected, qualified: TODAY_BASE.qualified + extra.qualified }
  const days = week === 'this' ? [today, ...THIS_WEEK] : LAST_WEEK
  const sum = settleAll(days)

  return (
    <div className="space-y-3 p-4">
      <Tabs
        label="结算周期"
        items={[
          { id: 'this', label: '本周' },
          { id: 'last', label: '上周' },
        ]}
        value={week}
        onChange={setWeek}
      />

      <Panel className="relative p-4">
        <div className="flex items-center gap-2">
          <span className="text-[12px] text-ink-2">{week === 'this' ? '本周应结（截至今天）' : '上周应结'}</span>
          <Demo>模拟金额</Demo>
        </div>
        <div className="tnum mt-1 text-[32px] leading-tight font-semibold tracking-tight">{yuan(sum.total)}</div>
        <Art3D name="coins" size={64} className="absolute top-3 right-3" />
        <div className="tnum mt-3 grid grid-cols-3 gap-2 text-[12px]">
          <div className="rounded-xl bg-xt-bg px-3 py-2.5">
            <div className="text-ink-2">基础费</div>
            <div className="mt-0.5 text-[14px] font-semibold">{yuan(sum.base)}</div>
          </div>
          <div className="rounded-xl bg-xt-ok-soft px-3 py-2.5">
            <div className="text-ink-2">+ 合格加成</div>
            <div className="mt-0.5 text-[14px] font-semibold text-xt-ok">{yuan(sum.bonus)}</div>
          </div>
          <div className="rounded-xl bg-xt-bad-soft px-3 py-2.5">
            <div className="text-ink-2">− 异常扣减</div>
            <div className="mt-0.5 text-[14px] font-semibold text-xt-bad">{yuan(sum.deduct)}</div>
          </div>
        </div>
        <p className="tnum mt-3 text-[12px] leading-5 text-ink-2">
          每件：基础费 {yuan(RATE.base)} + 合格加成 {yuan(RATE.bonus)} − 异常扣减 {yuan(RATE.deduct)}
        </p>
      </Panel>

      <Title className="pt-1">结算明细</Title>
      <Panel className="divide-y divide-xt-line px-4">
        {days.map((d, i) => (
          <DayRow key={d.date} day={d} live={week === 'this' && i === 0} />
        ))}
      </Panel>
      {week === 'this' && (
        <Note>
          今天的数字会随「任务」取袋和「扫码」收袋、质检实时变化。
          <button type="button" className="ml-1 text-ink-2 underline underline-offset-2" onClick={() => go('scan')}>
            去扫码
          </button>
        </Note>
      )}

      <Title className="pt-1">清洁批次记录</Title>
      <Panel className="divide-y divide-xt-line px-4">
        {BATCHES.map((b) => (
          <div key={b.id} className="flex items-center gap-3 py-3.5">
            <Art3D name="clean" size={44} />
            <div className="min-w-0 flex-1">
              <Mono className="text-[13px] font-medium">{b.id}</Mono>
              <div className="tnum mt-0.5 text-[12px] text-ink-2">
                {b.time} · {b.count} 只
              </div>
              <div className="tnum text-[12px] text-ink-2">{b.result ? `合格 ${b.result.pass} · 维修 ${b.result.repair} · 退役 ${b.result.retire}` : '结果待出'}</div>
            </div>
            <StatusIcon size="sm" tone={b.result ? 'teal' : 'blue'} label={b.result ? '已完成' : '清洁中'} en={b.result ? EN.已完成 : EN.清洁中} />
          </div>
        ))}
      </Panel>
    </div>
  )
}
