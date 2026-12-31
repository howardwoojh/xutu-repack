// 身份选择：开场引导之后的页面，选完直接进对应身份的主页。
// 之后可以从消费者端「我的 → 切换身份」或 B 端顶栏左上角回到这里。
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Check } from 'lucide-react'
import { Art3D, Logo, type Art3DName } from '../components/art'
import { Btn, cx, Footer, Page, Pill, Scroll } from '../components/ui'
import { homeOf, IDENTITIES, identityLabel, useIdentity, type Identity } from '../store/useIdentity'
import { useStore } from '../store/useStore'

const ART: Record<Identity, Art3DName> = { consumer: 'consumer', merchant: 'store', courier: 'van' }

export function IdentityPage() {
  const current = useIdentity((s) => s.identity)
  const choose = useIdentity((s) => s.choose)
  const onboarded = useStore((s) => s.completeOnboarding)
  const nav = useNavigate()
  const [picked, setPicked] = useState<Identity>(current ?? 'consumer')

  const enter = () => {
    choose(picked)
    onboarded() // 选了身份就直接进主页，不再绕回引导
    nav(homeOf(picked), { replace: true })
  }

  return (
    <Page>
      <Scroll className="px-5 pt-10 pb-4">
        <Logo size={22} />
        <h1 className="mt-10 text-[30px] leading-tight font-normal tracking-tight">选择你的身份</h1>
        <p className="mt-3 text-[14px] leading-6 text-ink-2">续途把消费者、商家和快递公司连在同一个循环里。选一个身份进入，之后随时可以切换。</p>

        <fieldset className="mt-7 space-y-3">
          <legend className="sr-only">身份</legend>
          {IDENTITIES.map((it) => {
            const on = it.id === picked
            return (
              <label
                key={it.id}
                className={cx(
                  'relative flex cursor-pointer items-center gap-3 rounded-card border bg-card p-3 pr-4 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-leaf',
                  on ? 'border-leaf ring-1 ring-leaf' : 'border-line',
                )}
              >
                <input type="radio" name="identity" value={it.id} checked={on} onChange={() => setPicked(it.id)} className="sr-only" />
                <span className={cx('grid h-16 w-16 shrink-0 place-items-center rounded-inner transition-colors', on ? 'bg-leaf-soft' : 'bg-paper')}>
                  <Art3D name={ART[it.id]} size={56} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="text-[16px] font-medium">{it.label}</span>
                    {it.id === current && <Pill tone="gray" className="h-5 px-2 text-[11px]">当前</Pill>}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-5 text-ink-2">{it.desc}</span>
                </span>
                <span aria-hidden className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors', on ? 'border-leaf bg-leaf text-white' : 'border-line')}>
                  {on && <Check size={14} strokeWidth={2.5} />}
                </span>
              </label>
            )
          })}
        </fieldset>
      </Scroll>
      <Footer>
        <Btn onClick={enter}>以{identityLabel(picked)}身份进入</Btn>
        <p className="mt-3 text-center text-[12px] leading-5 text-ink-3">演示原型，不做真实身份验证，全部数据为模拟数据</p>
      </Footer>
    </Page>
  )
}
