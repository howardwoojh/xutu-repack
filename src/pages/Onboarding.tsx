import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Art3D, Logo } from '../components/art'
import { Btn, cx, DemoTag, Footer, Page } from '../components/ui'
import { useStore } from '../store/useStore'

const SLIDES = [
  { art: <Art3D name="bags" size={216} />, title: 'Give Packaging\na Second Life.', body: '你收到的循环包装不是垃圾。还回来，它会被清洁、检修，再次出发。' },
  { art: <Art3D name="return" size={216} />, title: '就近归还，\n两步完成。', body: '先扫包装码识别，再到驿站、回收柜或便利店完成确认。' },
  { art: <Art3D name="reward" size={216} />, title: '每一次归还，\n都看得见。', body: '归还获得积分，可兑换优惠券和好物，并记录你的环保贡献。' },
]

export function Welcome() {
  const [step, setStep] = useState(0)
  const nav = useNavigate()
  const done = useStore((s) => s.completeOnboarding)
  const user = useStore((s) => s.user)
  const login = step === SLIDES.length

  const enter = () => {
    done()
    nav('/', { replace: true })
  }

  if (login)
    return (
      <Page>
        <div className="flex flex-1 flex-col px-6 pt-10">
          <Logo size={22} />
          <h1 className="mt-12 text-[30px] leading-tight font-normal tracking-tight">欢迎使用续途</h1>
          <p className="mt-3 text-[14px] leading-6 text-ink-2">这是一个可点击的产品原型。下面是预置的演示账号，不会发送验证码，也不会收集任何真实信息。</p>

          <div className="mt-8 rounded-card bg-card p-5 shadow-card">
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-ink-3">演示账号</span>
              <DemoTag>无真实验证</DemoTag>
            </div>
            <div className="num mt-2 text-[26px]">{user.phone}</div>
            <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-4">
              <div>
                <div className="text-[12px] text-ink-3">昵称</div>
                <div className="mt-1 text-[15px]">{user.name}</div>
              </div>
              <div>
                <div className="text-[12px] text-ink-3">所在小区</div>
                <div className="mt-1 text-[15px]">
                  {user.city} · {user.community}
                </div>
              </div>
            </div>
          </div>
        </div>
        <Footer>
          <Btn onClick={enter}>进入续途</Btn>
          <p className="mt-3 text-center text-[12px] leading-5 text-ink-3">网点、地图、积分和环保数据均为模拟数据</p>
        </Footer>
      </Page>
    )

  const s = SLIDES[step]
  return (
    <Page>
      <div className="flex items-center justify-between px-6 pt-4">
        <Logo size={18} />
        <button type="button" className="h-10 px-2 text-[14px] text-ink-2" onClick={() => setStep(SLIDES.length)}>
          跳过
        </button>
      </div>
      <div className="flex flex-1 flex-col justify-center px-6">
        <div key={step} className="animate-fade">
          <div className="grid h-[240px] place-items-center">{s.art}</div>
          <h1 className="mt-8 text-[32px] leading-[1.15] font-normal tracking-tight whitespace-pre-line">{s.title}</h1>
          <p className="mt-4 max-w-[300px] text-[15px] leading-6 text-ink-2">{s.body}</p>
        </div>
      </div>
      <Footer>
        <div className="mb-5 flex gap-1.5" aria-hidden>
          {SLIDES.map((_, i) => (
            <span key={i} className={cx('h-1.5 rounded-full transition-all', i === step ? 'w-6 bg-forest' : 'w-1.5 bg-line')} />
          ))}
        </div>
        <Btn onClick={() => setStep(step + 1)}>{step === SLIDES.length - 1 ? '开始使用' : '下一步'}</Btn>
      </Footer>
    </Page>
  )
}
