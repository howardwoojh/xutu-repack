import { beforeEach, describe, expect, it } from 'vitest'
import { homeOf, IDENTITIES, identityLabel, isIdentity, useIdentity } from './useIdentity'

describe('身份', () => {
  beforeEach(() => useIdentity.setState({ identity: null }))

  it('一开始没有身份，需要先选', () => {
    expect(useIdentity.getState().identity).toBeNull()
  })

  it('三种身份各有自己的首页', () => {
    expect(IDENTITIES.map((i) => i.id)).toEqual(['consumer', 'merchant', 'courier'])
    expect(homeOf('consumer')).toBe('/')
    expect(homeOf('merchant')).toBe('/biz/merchant')
    expect(homeOf('courier')).toBe('/biz/courier')
  })

  it('选定后记住身份，可以再切换', () => {
    useIdentity.getState().choose('merchant')
    expect(useIdentity.getState().identity).toBe('merchant')
    useIdentity.getState().choose('courier')
    expect(useIdentity.getState().identity).toBe('courier')
    expect(identityLabel('courier')).toBe('快递公司')
  })

  it('不认识的值不算身份', () => {
    expect(isIdentity('merchant')).toBe(true)
    expect(isIdentity('admin')).toBe(false)
    expect(isIdentity(null)).toBe(false)
  })
})
