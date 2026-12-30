import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Building2, ChevronRight, FlaskConical, Info, MapPin, Recycle, Store, Users } from 'lucide-react'
import { TREE_STAGES, TreeArt, treeStage } from '../components/art'
import { ChartCard, LineChart, RankBars, Ring, TileMap } from '../components/charts'
import { Card, cx, DemoTag, IconBtn, Page, Scroll, Segmented, Stat, Thumb, TopBar } from '../components/ui'
import { CITIES, DISTRICT_TILES, PLATFORM_TOTALS, PLATFORM_TREND } from '../data/platform'
import { DEMO_CITY } from '../data/stations'
import { compact, date, kg, n } from '../lib/format'
import { IMPACT, TIERS } from '../lib/rules'
import { useStore, useSummary } from '../store/useStore'

const YEAR_GOAL = 24

function monthsBack(count: number) {
  const now = new Date()
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (count - 1 - i), 1)
    return { y: d.getFullYear(), m: d.getMonth(), label: `${d.getMonth() + 1}月` }
  })
}

export function Impact() {
  const returns = useStore((s) => s.returns)
  const ledger = useStore((s) => s.ledger)
  const sum = useSummary()
  const [range, setRange] = useState<'6' | '12'>('6')

  const months = monthsBack(Number(range))
  const points = months.map((mo) => ({
    label: mo.label,
    value: returns.filter((r) => {
      const d = new Date(r.at)
      return d.getFullYear() === mo.y && d.getMonth() === mo.m
    }).length,
  }))

  const distinct = new Set(returns.map((r) => r.pkgId)).size
  const waste = kg(sum.impact.wasteG)
  const co2 = kg(sum.impact.co2G)
  const thisYear = returns.filter((r) => new Date(r.at).getFullYear() === new Date().getFullYear()).length
  const stage = treeStage(sum.impact.count)
  const nextStage = TREE_STAGES[stage + 1]

  const journal = useMemo(() => {
    const sorted = [...returns].sort((a, b) => a.at - b.at)
    const items: { at: number; title: string; body: string }[] = []
    if (sorted[0]) items.push({ at: sorted[0].at, title: '第一次归还', body: `在 ${sorted[0].stationName} 归还了第一件循环包装。` })
    for (const t of TIERS.slice(1)) {
      const r = sorted[t.min - 1]
      if (r) items.push({ at: r.at, title: `升级为 ${t.name}`, body: `累计归还达到 ${t.min} 件。` })
    }
    for (const e of ledger.filter((x) => x.source === 'streak')) items.push({ at: e.at, title: e.title.replace('奖励', ''), body: `获得 ${e.points} 积分。` })
    return items.sort((a, b) => b.at - a.at)
  }, [returns, ledger])

  const tiles = [
    { label: '累计归还包装', value: distinct, unit: '件', note: '按不同包装编号计' },
    { label: '累计循环次数', value: sum.impact.count, unit: '次', note: '同一包装多轮归还累计' },
    { label: '减少包装废弃物', value: waste.value, unit: waste.unit, note: '按替代的一次性包装重量' },
    { label: '估算减排 CO₂', value: co2.value, unit: co2.unit, note: '按演示系数估算' },
  ]

  return (
    <Page>
      <TopBar title="环保贡献" right={<IconBtn label="计算口径" to="/impact/method"><Info size={19} strokeWidth={1.6} /></IconBtn>} />
      <Scroll className="space-y-4 px-5 pb-6">
        <div className="flex items-center justify-between px-1">
          <p className="text-[13px] text-ink-3">以下数字基于模拟数据与演示系数</p>
          <DemoTag />
        </div>

        <div className="grid grid-cols-2 gap-3">
          {tiles.map((t) => (
            <Card key={t.label} to="/impact/method" className="p-4">
              <Stat label={t.label} value={t.value} unit={t.unit} />
              <div className="mt-2 text-[11px] leading-4 text-ink-3">{t.note}</div>
            </Card>
          ))}
        </div>

        <div className="pt-1">
          <Segmented
            items={[
              { id: '6', label: '近 6 个月' },
              { id: '12', label: '近 12 个月' },
            ]}
            value={range}
            onChange={setRange}
          />
        </div>
        <ChartCard title="每月归还件数" subtitle="系统核验通过的归还，按月统计" table={{ head: ['月份', '归还（件）'], rows: points.map((p, i) => [`${months[i].y} 年 ${p.label}`, p.value]) }}>
          <LineChart points={points} unit="件" />
        </ChartCard>

        <Card className="flex items-center gap-5 p-5">
          <Ring value={thisYear} max={YEAR_GOAL} size={132} label={`年度目标：已归还 ${thisYear} 件，目标 ${YEAR_GOAL} 件`}>
            <div>
              <div className="num text-[34px] leading-none">{thisYear}</div>
              <div className="mt-1 text-[11px] text-ink-3">/ {YEAR_GOAL} 件</div>
            </div>
          </Ring>
          <div className="min-w-0 flex-1">
            <div className="text-[15px] font-medium">{new Date().getFullYear()} 年度目标</div>
            <p className="mt-1 text-[13px] leading-5 text-ink-2">
              {thisYear >= YEAR_GOAL ? '今年的目标已经完成。' : `每月归还 2 件即可达成。还差 ${YEAR_GOAL - thisYear} 件。`}
            </p>
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-medium">环保成长树</span>
            <span className="text-[13px] text-ink-2">{TREE_STAGES[stage].name}阶段</span>
          </div>
          <div className="grid place-items-center py-2">
            <TreeArt stage={stage} />
          </div>
          <div className="flex items-center justify-between gap-1">
            {TREE_STAGES.map((s, i) => (
              <div key={s.name} className="flex-1 text-center">
                <div className={cx('mx-auto h-1.5 rounded-full', i <= stage ? 'bg-leaf' : 'bg-line')} />
                <div className={cx('mt-2 text-[11px]', i <= stage ? 'text-ink' : 'text-ink-3')}>{s.name}</div>
                <div className="text-[10px] text-ink-3">{s.min} 件</div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[13px] text-ink-2">{nextStage ? `再归还 ${nextStage.min - sum.impact.count} 件，成长为「${nextStage.name}」。` : '你的树已经枝繁叶茂。'}</p>
        </Card>

        <section>
          <h2 className="mb-3 px-1 text-[17px] font-medium">成长记录</h2>
          <Card className="p-5">
            {journal.length === 0 ? (
              <p className="text-[13px] text-ink-3">完成第一次归还后，这里会开始记录。</p>
            ) : (
              <ol>
                {journal.map((j, i) => (
                  <li key={`${j.at}-${j.title}`} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <span className="mt-1.5 h-2.5 w-2.5 rounded-full bg-leaf" />
                      {i < journal.length - 1 && <span className="w-px flex-1 bg-line" />}
                    </div>
                    <div className="pb-5">
                      <div className="text-[15px]">{j.title}</div>
                      <div className="mt-0.5 text-[13px] text-ink-2">{j.body}</div>
                      <div className="mt-0.5 text-[12px] text-ink-3">{date(j.at)}</div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </section>

        <Card to="/impact/platform" tone="forest" className="flex items-center gap-4 p-5">
          <div className="min-w-0 flex-1">
            <div className="text-[13px] text-on-forest-2">全平台累计回收</div>
            <div className="num mt-1 text-[30px] leading-none">{compact(PLATFORM_TOTALS.returns)} 件</div>
            <div className="mt-2 text-[13px] text-on-forest-2">查看平台与城市数据</div>
          </div>
          <ChevronRight size={22} strokeWidth={1.5} />
        </Card>
      </Scroll>
    </Page>
  )
}

export function PlatformImpact() {
  const monthLabels = monthsBack(12)
  const trend = PLATFORM_TREND.map((v, i) => ({ label: monthLabels[i].label, value: v }))
  const tiles = [
    { icon: Recycle, label: '累计回收包装', value: compact(PLATFORM_TOTALS.returns), unit: '件' },
    { icon: Users, label: '参与用户', value: compact(PLATFORM_TOTALS.users), unit: '人' },
    { icon: Store, label: '合作商家', value: n(PLATFORM_TOTALS.merchants), unit: '家' },
    { icon: MapPin, label: '回收网点', value: n(PLATFORM_TOTALS.stations), unit: '个' },
    { icon: FlaskConical, label: '减少包装废弃物', value: (PLATFORM_TOTALS.wasteKg / 1000).toFixed(1), unit: '吨' },
    { icon: Building2, label: '开通城市', value: PLATFORM_TOTALS.cities, unit: '座' },
  ]
  return (
    <Page>
      <TopBar title="平台数据" right={<IconBtn label="计算口径" to="/impact/method"><Info size={19} strokeWidth={1.6} /></IconBtn>} />
      <Scroll className="space-y-4 px-5 pb-6">
        <div className="flex gap-3 rounded-card bg-mist p-4 text-[13px] leading-5 text-ink-2">
          <Info size={18} strokeWidth={1.6} className="mt-0.5 shrink-0" />
          <p>本页全部为原型阶段的模拟数据，不代表任何真实的回收量或减排成果。</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          {tiles.map((t) => (
            <Card key={t.label} className="p-4">
              <Thumb size={36} tone="leaf">
                <t.icon size={17} strokeWidth={1.6} />
              </Thumb>
              <div className="mt-3">
                <Stat label={t.label} value={t.value} unit={t.unit} />
              </div>
            </Card>
          ))}
        </div>

        <ChartCard title="平台每月回收量" subtitle="单位：万件 · 近 12 个月" table={{ head: ['月份', '回收（万件）'], rows: trend.map((p, i) => [`${monthLabels[i].y} 年 ${p.label}`, p.value.toFixed(1)]) }}>
          <LineChart points={trend} unit="万件" />
        </ChartCard>

        <ChartCard
          title="城市循环参与"
          subtitle="各城市累计回收件数，点按查看详情"
          table={{ head: ['城市', '回收（件）', '归还率'], rows: CITIES.map((c) => [c.city, c.returns, `${Math.round(c.rate * 100)}%`]) }}
        >
          <RankBars
            unit="件"
            highlight={DEMO_CITY}
            rows={CITIES.map((c) => ({ name: c.city, value: c.returns, detail: `参与用户 ${compact(c.users)} · 网点 ${n(c.stations)} 个 · 归还率 ${Math.round(c.rate * 100)}%` }))}
          />
        </ChartCard>

        <ChartCard
          title={`${DEMO_CITY}城市回收地图`}
          subtitle="按行政区的累计回收件数。方块为示意排布，不是地理边界"
          table={{ head: ['行政区', '回收（件）'], rows: [...DISTRICT_TILES].sort((a, b) => b.returns - a.returns).map((d) => [`${d.name}区`, d.returns]) }}
        >
          <TileMap unit="件" tiles={DISTRICT_TILES.map((d) => ({ name: d.name, col: d.col, row: d.row, value: d.returns }))} />
        </ChartCard>
      </Scroll>
    </Page>
  )
}

export function Method() {
  const rows = [
    { name: '累计归还包装', formula: '系统核验通过的归还记录中，不同包装编号的数量', src: '归还记录' },
    { name: '累计循环次数', formula: '系统核验通过的归还记录总数', src: '归还记录' },
    { name: '减少包装废弃物', formula: '归还次数 × 每次被替代的一次性包装重量', src: '演示系数' },
    { name: '估算减排 CO₂', formula: '归还次数 × 每次循环的净减排系数', src: '演示系数' },
  ]
  return (
    <Page>
      <TopBar title="计算口径" />
      <Scroll className="space-y-4 px-5 pb-6">
        <div className="flex gap-3 rounded-card bg-amber-soft p-4 text-[13px] leading-5 text-amber-ink">
          <Info size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" />
          <p>
            <span className="font-medium">DEMO DATA。</span>
            下面的系数是原型阶段的假设值，仅用于演示数据如何呈现。它们没有经过生命周期评估（LCA），不能作为真实减排成果引用。
          </p>
        </div>

        <Card className="divide-y divide-line px-5">
          {rows.map((r) => (
            <div key={r.name} className="py-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[15px] font-medium">{r.name}</span>
                <span className="shrink-0 text-[12px] text-ink-3">{r.src}</span>
              </div>
              <p className="mt-1 text-[13px] leading-5 text-ink-2">{r.formula}</p>
            </div>
          ))}
        </Card>

        <section>
          <h2 className="mb-3 flex items-center gap-2 px-1 text-[15px] font-medium">
            演示系数 <DemoTag>假设值</DemoTag>
          </h2>
          <Card className="p-5">
            <table className="w-full text-[14px]">
              <thead>
                <tr className="text-left text-[12px] text-ink-3">
                  <th className="pb-3 font-normal">包装类型</th>
                  <th className="pb-3 text-right font-normal">替代的一次性包装</th>
                  <th className="pb-3 text-right font-normal">净减排 CO₂e</th>
                </tr>
              </thead>
              <tbody className="tnum">
                <tr className="border-t border-line">
                  <td className="pt-3">循环袋</td>
                  <td className="pt-3 text-right">{IMPACT.wasteG.bag} g / 次</td>
                  <td className="pt-3 text-right">{IMPACT.co2G.bag} g / 次</td>
                </tr>
              </tbody>
            </table>
          </Card>
        </section>

        <section>
          <h2 className="mb-3 px-1 text-[15px] font-medium">统计边界</h2>
          <Card className="space-y-3 p-5 text-[14px] leading-6 text-ink-2">
            <p>只统计系统核验通过的归还。扫了包装码但没有在网点完成确认的，不计入任何数据。</p>
            <p>净减排应当扣除循环包装自身的生产、清洁和逆向运输排放。正式产品需要用实测的回收率、清洁能耗和运输距离替换演示系数。</p>
            <p>平台数据为模拟的汇总值，与个人数据使用相同口径。</p>
          </Card>
        </section>

        <Link to="/impact" className="block text-center text-[13px] text-ink-2">
          返回我的环保贡献
        </Link>
      </Scroll>
    </Page>
  )
}
