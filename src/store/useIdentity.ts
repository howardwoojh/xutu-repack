// 身份：App 一打开先选自己是消费者、商家还是快递公司，选定后进入对应的一端。
// 单独存一份（不放进消费者端的 useStore），所以「重置全部演示数据」不会把身份清掉。
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Identity = 'consumer' | 'merchant' | 'courier'

export const IDENTITIES: { id: Identity; label: string; desc: string }[] = [
  { id: 'consumer', label: '消费者', desc: '扫码归还循环袋，领积分换券' },
  { id: 'merchant', label: '商家', desc: '给订单绑袋，管理库存和回流' },
  { id: 'courier', label: '快递公司', desc: '顺路回收，扫码质检，网点结算' },
]

export const isIdentity = (v: unknown): v is Identity => IDENTITIES.some((i) => i.id === v)
export const identityLabel = (id: Identity) => IDENTITIES.find((i) => i.id === id)!.label

/** 每个身份的首页。商家和快递公司落到 /biz 下各自的默认 Tab。 */
export const homeOf = (id: Identity) => (id === 'consumer' ? '/' : `/biz/${id}`)

interface IdentityState {
  /** null 表示还没选过，此时任何地址都会先到 /identity */
  identity: Identity | null
  choose: (id: Identity) => void
}

export const useIdentity = create<IdentityState>()(
  persist(
    (set) => ({
      identity: null,
      choose: (id) => set({ identity: id }),
    }),
    {
      name: 'xutu-identity-v1',
      version: 1,
      // 本地存的值不认识时当作没选过，而不是带着坏值进入
      merge: (saved, current) => {
        const id = (saved as { identity?: unknown } | undefined)?.identity
        return { ...current, identity: isIdentity(id) ? id : null }
      },
    },
  ),
)
