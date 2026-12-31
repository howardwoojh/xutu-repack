import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Art3D, Logo } from '../components/art'
import { Btn, cx, Footer, Page } from '../components/ui'
import { useStore } from '../store/useStore'

const SLIDES = [
  { art: <Art3D name="bags" size={216} />, title: 'Give Packaging\na Second Life.', body: '你收到的循环包装不是垃圾。还回来，它会被清洁、检修，再次出发。' },
  { art: <Art3D name="return" size={216} />, title: '就近归还，\n两步完成。', body: '先扫包装码识别，再到驿站、回收柜或便利店完成确认。' },
  { art: <Art3D name="reward" size={216} />, title: '每一次归还，\n都看得见。', body: '归还获得积分，可兑换优惠券和好物，并记录你的环保贡献。' },
]

/** 开场引导：打开 App 最先看到的三屏，看完（或跳过）去选择身份。 */
export function Welcome() {
  const [step, setStep] = useState(0)
  const nav = useNavigate()
  const done = useStore((s) => s.completeOnboarding)

  const finish = () => {
    done()
    nav('/identity', { replace: true })
  }

  const s = SLIDES[step]
  return (
    <Page>
      <div className="flex items-center justify-between px-6 pt-4">
        <Logo size={18} />
        <button type="button" className="h-10 px-2 text-[14px] text-ink-2" onClick={finish}>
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
        <Btn onClick={() => (step === SLIDES.length - 1 ? finish() : setStep(step + 1))}>{step === SLIDES.length - 1 ? '开始使用' : '下一步'}</Btn>
      </Footer>
    </Page>
  )
}
