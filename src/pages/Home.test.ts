import { describe, expect, it } from 'vitest'
import { focusPackage, returnStep } from './Home'
import type { Pkg, PkgStatus } from '../store/types'

const pkg = (id: string, status: PkgStatus, deliveredAt: number | null = null) => ({ id, status, deliveredAt }) as Pkg

describe('home return progress', () => {
  it('prefers the oldest pending return', () => {
    expect(focusPackage([pkg('newer', 'pending', 20), pkg('older', 'pending', 10)])?.id).toBe('older')
  })

  it('keeps showing an in-transit package when no delivered return is active', () => {
    expect(focusPackage([pkg('done', 'returned', 10), pkg('incoming', 'shipped')])?.id).toBe('incoming')
  })

  it('maps the full journey to five visible steps', () => {
    expect(['shipped', 'delivered', 'pending', 'returning', 'returned'].map((status) => returnStep(pkg(status, status as PkgStatus)))).toEqual([0, 1, 2, 3, 4])
  })
})
