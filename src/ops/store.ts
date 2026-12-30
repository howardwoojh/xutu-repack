// 续途运营工作台 — 会话内状态（不写入 localStorage，刷新即恢复初始演示数据）
import { create } from 'zustand'
import { applyTransition, type Pkg, type PkgEvent, type Role, type Status } from './model'
import { DEMO_NOW, buildDataset, orderIdAt } from './mock'

interface OpsState {
  packages: Pkg[]
  events: PkgEvent[]
  /** 演示时钟：每次操作前进 1 分钟，保证流转记录先后有序 */
  ticks: number
  role: Role
  scope: Record<Role, string>
  setRole: (role: Role) => void
  setScope: (id: string) => void
  /** 唯一能改包装状态的入口，规则在 applyTransition */
  act: (pkgId: string, to: Status) => { ok: true } | { ok: false; reason: string }
  reset: () => void
}

const initial = () => ({ ...buildDataset(), ticks: 0 })

export const nowOf = (ticks: number) => DEMO_NOW + ticks * 60_000

export const useOps = create<OpsState>((set, get) => ({
  ...initial(),
  role: 'merchant',
  scope: { merchant: 'all', station: 'all' },
  setRole: (role) => set({ role }),
  setScope: (id) => set((s) => ({ scope: { ...s.scope, [s.role]: id } })),
  act: (pkgId, to) => {
    const s = get()
    const pkg = s.packages.find((p) => p.id === pkgId)
    if (!pkg) return { ok: false, reason: '没有找到这件包装' }
    const at = nowOf(s.ticks) + 60_000
    const scopeId = s.scope[s.role]
    const res = applyTransition(pkg, to, {
      at,
      role: s.role,
      stationId: s.role === 'station' && scopeId !== 'all' ? scopeId : undefined,
      orderId: to === '运输中' ? orderIdAt(at, 9000 + s.ticks) : undefined,
    })
    if (!res.ok) return res
    set({
      packages: s.packages.map((p) => (p.id === pkgId ? res.pkg : p)),
      events: [res.event, ...s.events],
      ticks: s.ticks + 1,
    })
    return { ok: true }
  },
  reset: () => set(initial()),
}))
