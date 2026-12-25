import { describe, expect, it } from 'vitest'
import { availableSeats, generateTicketCode, isValidCardNumber } from './ticket'

describe('availableSeats', () => {
  it.each([
    ['published', 5, 0, 5],
    ['published', 5, 3, 2],
    ['published', 5, 5, 0],
    ['published', 5, 6, 0],
    ['draft', 5, 1, 4],
    ['cancelled', 5, 0, 0],
  ])('evento %s de lotação %i com %i ocupadas tem %i disponíveis', (status, capacity, occupied, expected) => {
    expect(availableSeats({ status, capacity }, occupied)).toBe(expected)
  })
})

describe('generateTicketCode', () => {
  it('tem 8 caracteres de A a Z e 0 a 9', () => {
    expect(generateTicketCode(() => 0)).toBe('AAAAAAAA')
    expect(generateTicketCode((size) => size - 1)).toBe('99999999')
    expect(generateTicketCode((size) => Math.floor(Math.random() * size))).toMatch(/^[A-Z0-9]{8}$/)
  })
})

describe('isValidCardNumber', () => {
  it('aceita 16 dígitos', () => {
    expect(isValidCardNumber('4000000000000001')).toBe(true)
  })

  it.each([
    '',
    '400000000000001',
    '40000000000000011',
    '400000000000000a',
    '4000 0000 0000 0001',
    '4000-0000-0000-0001',
    '4000000000000001\n',
  ])('recusa "%s"', (cardNumber) => {
    expect(isValidCardNumber(cardNumber)).toBe(false)
  })
})
