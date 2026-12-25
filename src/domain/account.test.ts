import { describe, expect, it } from 'vitest'
import { normalizeEmail, normalizeName } from './account'

describe('conta', () => {
  it('normaliza nome e e-mail', () => {
    expect(normalizeName('  Ana Lima  ')).toBe('Ana Lima')
    expect(normalizeEmail('  Ana@Example.COM ')).toBe('ana@example.com')
  })
})
