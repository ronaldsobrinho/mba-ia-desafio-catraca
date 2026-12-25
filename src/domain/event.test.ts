import { describe, expect, it } from 'vitest'
import { validateEventForm, type EventForm } from './event'

const now = new Date('2030-01-10T15:00:00Z')

const form: EventForm = {
  name: 'Show de teste',
  startsAt: '2030-02-10T20:00',
  location: 'Bar Central',
  capacity: '100',
  price: '150,00',
}

const errorsFor = (changes: Partial<EventForm>) => {
  const result = validateEventForm({ ...form, ...changes }, now)
  return result.ok ? {} : result.errors
}

describe('validateEventForm', () => {
  it('aceita dados válidos', () => {
    const result = validateEventForm({ ...form, name: '  Show de teste ', location: ' Bar Central  ' }, now)
    expect(result).toEqual({
      ok: true,
      data: {
        name: 'Show de teste',
        startsAt: new Date('2030-02-10T23:00:00Z'),
        location: 'Bar Central',
        capacity: 100,
        priceCents: 15000,
      },
    })
  })

  it.each([
    ['150', 15000],
    ['150,00', 15000],
    ['150.00', 15000],
    ['1.234,56', 123456],
    ['1.234', 123400],
    ['0,5', 50],
  ])('interpreta o preço %s', (price, priceCents) => {
    expect(validateEventForm({ ...form, price }, now)).toMatchObject({ ok: true, data: { priceCents } })
  })

  const capacity = 'A lotação precisa ser um número inteiro a partir de 1'
  const positive = 'O preço precisa ser maior que zero'
  const format = 'Informe o preço em reais, com até 2 casas decimais'
  const date = 'Informe a data e a hora de início'

  it.each<[keyof EventForm, string, string]>([
    ['name', '   ', 'Informe o nome'],
    ['location', '', 'Informe o local'],
    ['startsAt', '', date],
    ['startsAt', '2030-02-30T20:00', date],
    ['startsAt', '2030-13-01T20:00', date],
    ['startsAt', 'amanhã', date],
    ['capacity', '', capacity],
    ['capacity', '0', capacity],
    ['capacity', '1,5', capacity],
    ['capacity', '-3', capacity],
    ['capacity', '2147483648', 'Informe um valor menor'],
    ['price', '0', positive],
    ['price', '-10', positive],
    ['price', '', format],
    ['price', 'dez', format],
    ['price', '10,999', format],
    ['price', '21474836,48', 'Informe um valor menor'],
  ])('recusa %s = "%s"', (field, value, message) => {
    expect(errorsFor({ [field]: value })).toEqual({ [field]: message })
  })

  it.each(['2030-01-09T20:00', '2030-01-10T12:00'])('recusa início no passado e no instante atual: %s', (startsAt) => {
    expect(errorsFor({ startsAt })).toEqual({ startsAt: 'A data de início precisa estar no futuro' })
  })

  it('aceita o minuto seguinte ao atual no horário de Brasília', () => {
    expect(errorsFor({ startsAt: '2030-01-10T12:01' })).toEqual({})
  })
})
