import { describe, expect, it } from 'vitest'
import { authorize } from './simulated-gateway'

const now = new Date('2030-01-10T15:00:00Z')

describe('authorize', () => {
  it.each([
    ['4000000000000001', true, 2_200, 4_000],
    ['4000000000000002', false, 2_200, 4_000],
    ['4000000000000003', true, 31_000, 37_000],
    ['4000000000000004', false, 31_000, 37_000],
    ['4000000000009999', false, 2_200, 4_000],
  ])('cartão %s: aprovado = %s, entre %i e %i ms', (card, approved, minMs, maxMs) => {
    for (const [random, delayMs] of [[0, minMs], [0.999999999, maxMs]]) {
      const response = authorize(card, now, () => random)
      expect(response.approved).toBe(approved)
      expect(response.respondAt.getTime() - now.getTime()).toBe(delayMs)
    }
  })
})
