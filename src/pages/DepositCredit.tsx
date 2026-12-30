import { useEffect, useMemo, useState } from 'react'
import { Check, ChevronRight, CircleAlert, CreditCard, RotateCcw } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Art3D, type Art3DName } from '../components/art'
import { PkgThumb } from '../components/bits'
import { Btn, Card, cx, DemoTag, Empty, Footer, Page, Pill, Scroll, Segmented, Thumb, toast, TopBar } from '../components/ui'
import { BAG_DEPOSIT, BAG_SIZES, depositModeLabel, depositStatusLabel, effectiveDepositStatus, type BagSize, type DepositMode } from '../lib/deposit'
import { dateTime, n } from '../lib/format'
import { useCredit, useDepositSummary, useStore } from '../store/useStore'
import type { DepositTransaction, Pkg } from '../store/types'

function DepositPill({ pkg }: { pkg: Pkg }) {
  const status = effectiveDepositStatus(pkg)
  const tone = status === 'exception' ? 'clay' : status === 'refund_pending' ? 'amber' : status === 'frozen' ? 'neutral' : 'leaf'
  return <Pill tone={tone}>{depositStatusLabel[status]}</Pill>
}

function PackageDepositRow({ pkg, onRefund }: { pkg: Pkg; onRefund?: () => void }) {
  return (
    <div className="py-4 first:pt-0 last:pb-0">
      <div className="flex items-start gap-3">
        <PkgThumb type={pkg.type} size={44} />
        <Link to={`/packages/${pkg.id}`} className="min-w-0 flex-1">
          <div className="tnum truncate text-[15px] font-medium">{pkg.orderId}</div>
          <div className="mt-0.5 truncate text-[12px] text-ink-3">包装 {pkg.id} · {depositModeLabel(pkg.depositMode)}</div>
        </Link>
        <DepositPill pkg={pkg} />
      </div>
      {pkg.depositMode === 'paid' && (
        <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
          <span className="text-[12px] text-ink-3">押金金额 <DemoTag className="ml-1">模拟金额</DemoTag></span>
          <span className="tnum text-[17px]">¥{pkg.depositAmount}</span>
        </div>
      )}
      {pkg.depositStatus === 'refund_pending' && onRefund && (
        <Btn size="sm" variant="secondary" className="mt-3" onClick={onRefund}>
          <RotateCcw size={15} strokeWidth={1.8} /> 模拟退款到账
        </Btn>
      )}
    </div>
  )
}

function TransactionRow({ entry }: { entry: DepositTransaction }) {
  const isRefund = entry.type === 'refund'
  return (
    <div className="flex items-center gap-3 py-3.5">
      <Thumb size={42} tone={isRefund ? 'leaf' : 'mist'}>
        {isRefund ? <RotateCcw size={18} strokeWidth={1.75} /> : <CreditCard size={18} strokeWidth={1.75} />}
      </Thumb>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px]">{isRefund ? '押金原路退款' : '押金冻结'}</div>
        <div className="mt-0.5 truncate text-[12px] text-ink-3">{entry.orderId} · {dateTime(entry.at)}</div>
      </div>
      <div className="text-right">
        <div className="tnum text-[15px]">{isRefund ? '+' : '−'}¥{entry.amount}</div>
        <div className={cx('mt-0.5 text-[11px]', entry.status === 'pending' ? 'text-amber-ink' : entry.status === 'failed' ? 'text-clay' : 'text-ink-3')}>
          {entry.status === 'pending' ? '处理中' : entry.status === 'failed' ? '异常' : '已完成'}
        </div>
      </div>
    </div>
  )
}

/** 两种使用方式的说明卡：左边一件 3D 物件，右边标题、状态和一句话。 */
function WayCard({ art, title, tag, children, to }: { art: Art3DName; title: string; tag: React.ReactNode; children: React.ReactNode; to?: string }) {
  return (
    <Card to={to} className="flex items-center gap-3 p-4">
      <span className="grid h-[72px] w-[72px] shrink-0 place-items-center">
        <Art3D name={art} size={72} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-[16px] font-medium">{title} {tag}</span>
        <span className="mt-1 block text-[13px] leading-5 text-ink-2">{children}</span>
      </span>
      {to && <ChevronRight size={18} strokeWidth={1.75} className="shrink-0 text-ink-3" />}
    </Card>
  )
}

export function DepositManagement() {
  const packages = useStore((state) => state.packages)
  const ledger = useStore((state) => state.depositLedger)
  const completeRefund = useStore((state) => state.completeRefund)
  const summary = useDepositSummary()
  const credit = useCredit()
  const [tab, setTab] = useState<'current' | 'history'>('current')
  // 异常的排最前，其次是退款处理中的，最后是冻结中的
  const rank = (pkg: Pkg) => {
    const status = effectiveDepositStatus(pkg)
    return status === 'exception' ? 0 : status === 'refund_pending' ? 1 : 2
  }
  const current = packages.filter((pkg) => ['exception', 'frozen', 'refund_pending'].includes(effectiveDepositStatus(pkg))).sort((a, b) => rank(a) - rank(b))
  const history = useMemo(() => [...ledger].sort((a, b) => b.at - a.at), [ledger])
  const statusLine = summary.pendingRefund
    ? `¥${n(summary.pendingRefund)} 押金正在原路退回`
    : summary.frozen
      ? `¥${n(summary.frozen)} 押金冻结中，归还后退回`
      : '当前没有冻结或待退的押金'

  return (
    <Page>
      <TopBar title="押金与免押" backTo="/profile" right={<DemoTag>模拟支付</DemoTag>} />
      <Scroll className="px-5 pb-6">
        {/* 主视觉和一句话状态 */}
        <section className="flex flex-col items-center text-center">
          <Art3D name="deposit-hero" size={156} />
          <h2 className="mt-2 text-[24px] leading-8 font-medium tracking-tight">{credit.eligible ? '你可以免押金用循环袋' : '暂时需要支付押金'}</h2>
          <p className="tnum mt-1 text-[13px] leading-5 text-ink-2">{statusLine}</p>
        </section>

        {/* 两种使用方式 */}
        <div className="mt-5 space-y-3">
          <WayCard art="deposit-free" title="免押金" to="/credit" tag={<Pill tone={credit.eligible ? 'leaf' : 'amber'}>{credit.eligible ? '当前可用' : '暂不可用'}</Pill>}>
            {credit.eligible ? '按续途的归还记录判断，零押金领用。' : `${credit.reasons[0] ?? '暂不满足条件'}。`}
          </WayCard>
          <WayCard art="deposit-paid" title="支付押金" tag={<DemoTag>模拟金额</DemoTag>}>
            M 号 ¥{BAG_DEPOSIT.M}，L 号 ¥{BAG_DEPOSIT.L}。网点核验通过后原路退回。
          </WayCard>
        </div>

        <Btn to="/deposit/new" className="mt-4">
          领用循环袋
        </Btn>

        <div className="mt-6">
          <Segmented
            items={[
              { id: 'current', label: `我的押金 ${current.length}` },
              { id: 'history', label: '收支记录' },
            ]}
            value={tab}
            onChange={setTab}
          />
        </div>

        {tab === 'current' &&
          (current.length === 0 ? (
            <Card className="mt-4">
              <Empty icon={<Check size={26} />} title="当前没有冻结或待退押金" hint="逾期不直接等于失信；有争议时可先提交申诉。" />
            </Card>
          ) : (
            <Card className="mt-4 divide-y divide-line p-5">
              {current.map((pkg) => (
                <PackageDepositRow
                  key={pkg.id}
                  pkg={pkg}
                  onRefund={
                    pkg.depositStatus === 'refund_pending'
                      ? () => {
                          if (completeRefund(pkg.id)) toast('模拟押金已原路退回')
                        }
                      : undefined
                  }
                />
              ))}
            </Card>
          ))}

        {tab === 'history' &&
          (history.length === 0 ? (
            <Card className="mt-4">
              <Empty icon={<CreditCard size={26} />} title="还没有押金收支记录" />
            </Card>
          ) : (
            <Card className="mt-4 divide-y divide-line px-4">
              {history.map((entry) => (
                <TransactionRow key={entry.id} entry={entry} />
              ))}
            </Card>
          ))}

        <p className="mt-4 px-1 text-[12px] leading-5 text-ink-3">没有接入真实支付，押金金额、冻结和退款状态都是 DEMO DATA。</p>
      </Scroll>
    </Page>
  )
}

export function CreditRecord() {
  const credit = useCredit()
  const appeals = useStore((state) => state.appeals)
  const accountOk = credit.accountStatus === 'normal' && credit.unresolvedAppeals === 0
  const checks = [
    { label: '累计归还', rule: '至少 3 次', value: `${credit.totalReturns} 次`, ok: credit.totalReturns >= 3 },
    { label: '按时归还率', rule: '不低于 80%', value: `${Math.round(credit.onTimeRate * 100)}%`, ok: credit.onTimeRate >= 0.8 },
    { label: '逾期记录', rule: '最多 1 次，普通逾期不算失信', value: `${credit.overdueReturns} 次`, ok: credit.overdueReturns <= 1 },
    {
      label: '账户和异常订单',
      rule: '账户正常，没有待处理的异常',
      value: credit.accountStatus !== 'normal' ? '人工核实中' : credit.unresolvedAppeals ? `${credit.unresolvedAppeals} 笔待处理` : '正常',
      ok: accountOk,
    },
  ]

  return (
    <Page>
      <TopBar title="续途平台免押" backTo="/profile" />
      <Scroll className="px-5 pb-6">
        <section className="flex flex-col items-center text-center">
          <Art3D name="deposit-free" size={156} />
          <h2 className="mt-2 text-[24px] leading-8 font-medium tracking-tight">{credit.eligible ? '可以免押金' : '暂时需要支付押金'}</h2>
          <p className="mt-1 text-[13px] leading-5 text-ink-2">
            {credit.eligible ? '下一只循环袋不用付押金。' : credit.reasons[0] ? `下一步：${credit.reasons[0]}。` : '还不满足免押条件。'}
          </p>
        </section>

        <Card className="mt-5 divide-y divide-line px-5">
          {checks.map((item) => (
            <div key={item.label} className="flex items-center gap-3 py-4">
              <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full', item.ok ? 'bg-leaf-soft text-leaf-ink' : 'bg-amber-soft text-amber-ink')}>
                {item.ok ? <Check size={15} strokeWidth={2.5} aria-label="已满足" /> : <CircleAlert size={15} strokeWidth={2} aria-label="未满足" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[14px]">{item.label}</span>
                <span className="mt-0.5 block text-[12px] text-ink-3">{item.rule}</span>
              </span>
              <span className="tnum shrink-0 text-[15px]">{item.value}</span>
            </div>
          ))}
        </Card>

        <p className="mt-4 px-1 text-[12px] leading-5 text-ink-3">
          只看你在续途的归还记录，不读取支付宝或芝麻信用数据。条件和阈值是原型假设，正式上线前需要法务和风控评估。
        </p>

        {appeals.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-3 px-1 text-[17px] font-medium">申诉处理记录</h2>
            <Card className="divide-y divide-line px-5">
              {appeals.map((appeal) => (
                <Link key={appeal.id} to={`/packages/${appeal.pkgId}`} className="flex items-center gap-3 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[14px]">{appeal.reason}</div>
                    <div className="mt-0.5 text-[12px] text-ink-3">{appeal.id} · {dateTime(appeal.at)}</div>
                  </div>
                  <Pill tone="amber">{appeal.status === 'resolved' ? '已处理' : '处理中'}</Pill>
                </Link>
              ))}
            </Card>
          </section>
        )}
      </Scroll>
      <Footer className="border-t border-line bg-card">
        <Btn to="/deposit/new">领用循环袋</Btn>
      </Footer>
    </Page>
  )
}

/** 单选卡片：选中时蓝色描边加右上角对勾，不只靠颜色区分。 */
function Choice({ selected, disabled, onSelect, className, children }: { selected: boolean; disabled?: boolean; onSelect: () => void; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-pressed={selected}
      onClick={onSelect}
      className={cx('relative w-full rounded-card border-2 text-left transition-colors duration-200', selected ? 'border-leaf bg-leaf-soft' : 'border-line bg-card', disabled && 'opacity-60', className)}
    >
      {children}
      <span className={cx('absolute top-3 right-3 grid h-5 w-5 place-items-center rounded-full', selected ? 'bg-leaf text-white' : 'border-[1.5px] border-line')} aria-hidden>
        {selected && <Check size={13} strokeWidth={3} />}
      </span>
    </button>
  )
}

export function NewDepositOrder() {
  const nav = useNavigate()
  const credit = useCredit()
  const create = useStore((state) => state.createPackageOrder)
  const [size, setSize] = useState<BagSize>('M')
  const [mode, setMode] = useState<DepositMode>('credit_free')
  const amount = BAG_DEPOSIT[size]

  useEffect(() => {
    if (!credit.eligible && mode === 'credit_free') setMode('paid')
  }, [credit.eligible, mode])

  const submit = () => {
    const result = create(mode, size)
    if (!result.ok) {
      toast(result.reason === 'credit' ? '当前记录暂不满足免押条件' : '演示订单已经创建，可在我的包装中查看')
      if (result.reason === 'duplicate') nav('/packages')
      return
    }
    toast(mode === 'credit_free' ? '免押订单已创建' : '模拟押金已冻结')
    nav(`/packages/${result.pkgId}`, { replace: true })
  }

  return (
    <Page>
      <TopBar title="领用循环袋" backTo="/deposit" right={<DemoTag>演示订单</DemoTag>} />
      <Scroll className="px-5 pb-4">
        {/* 只有循环袋一种包装，M、L 两个尺码 */}
        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">选择尺码</h2>
          <div className="grid grid-cols-2 gap-3">
            {BAG_SIZES.map((item) => (
              <Choice key={item.id} selected={size === item.id} onSelect={() => setSize(item.id)} className="p-4">
                <span className="flex h-[116px] items-end justify-center">
                  <Art3D name="deposit-bag" size={item.id === 'M' ? 88 : 114} />
                </span>
                <span className="mt-3 block text-[17px] font-medium">{item.name}</span>
                <span className="tnum mt-0.5 block text-[12px] text-ink-2">{item.hint} · 押金 ¥{BAG_DEPOSIT[item.id]}</span>
              </Choice>
            ))}
          </div>
        </section>

        <section className="mt-6">
          <h2 className="mb-3 px-1 text-[17px] font-medium">选择使用方式</h2>
          <div className="space-y-3">
            <Choice selected={mode === 'credit_free'} disabled={!credit.eligible} onSelect={() => setMode('credit_free')} className="flex items-center gap-3 p-4 pr-10">
              <span className="grid h-16 w-16 shrink-0 place-items-center">
                <Art3D name="deposit-free" size={64} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-[16px] font-medium">
                  免押金 <Pill tone={credit.eligible ? 'leaf' : 'amber'}>{credit.eligible ? '当前可用' : '暂不可用'}</Pill>
                </span>
                <span className="mt-1 block text-[13px] leading-5 text-ink-2">
                  {credit.eligible ? '按续途的归还记录判断，这一只不用付押金。' : `${credit.reasons[0] ?? '暂不满足条件'}，这次可以先支付押金。`}
                </span>
              </span>
            </Choice>
            <Choice selected={mode === 'paid'} onSelect={() => setMode('paid')} className="flex items-center gap-3 p-4 pr-10">
              <span className="grid h-16 w-16 shrink-0 place-items-center">
                <Art3D name="deposit-paid" size={64} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2 text-[16px] font-medium">
                  支付押金 <DemoTag>模拟</DemoTag>
                </span>
                <span className="tnum mt-1 block text-[13px] leading-5 text-ink-2">冻结 ¥{amount}，网点核验通过后原路退回。</span>
              </span>
            </Choice>
          </div>
        </section>

        <p className="mt-4 px-1 text-[12px] leading-5 text-ink-3">签收后 7 天内归还，另有 3 天宽限期；有争议可以申诉。</p>
      </Scroll>
      <Footer className="border-t border-line bg-card">
        <Btn disabled={mode === 'credit_free' && !credit.eligible} onClick={submit}>
          {mode === 'credit_free' ? '确认免押并创建订单' : `模拟支付 ¥${amount} 并创建订单`}
        </Btn>
      </Footer>
    </Page>
  )
}
