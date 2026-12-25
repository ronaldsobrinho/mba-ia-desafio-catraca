import { describe, expect, it } from 'vitest'
import { formatDateTime, formatPrice } from './format'

describe('formatação', () => {
  it('formata preço e data', () => {
    expect(formatPrice(123456)).toBe('R$ 1.234,56')
    expect(formatPrice(123456789)).toBe('R$ 1.234.567,89')
    expect(formatPrice(5)).toBe('R$ 0,05')
    // 01h de UTC ainda é o dia anterior em Brasília.
    expect(formatDateTime(new Date('2030-01-01T01:30:00Z'))).toBe('31/12/2029 22:30')
  })
})
