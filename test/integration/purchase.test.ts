import { PrismaClient, type EventStatus } from '@prisma/client'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { seed } from '../../prisma/seed'
import { createEventRepository } from '../../src/repositories/event-repository'
import { createTicketRepository } from '../../src/repositories/ticket-repository'
import { createPurchaseService } from '../../src/services/purchase-service'

const prisma = new PrismaClient()
const events = createEventRepository(prisma)
const tickets = createTicketRepository(prisma)
const service = createPurchaseService({ events, tickets })

let organizerId: string
let participantId: string

const clear = async () => {
  await prisma.ticket.deleteMany()
  await prisma.event.deleteMany()
}

beforeAll(async () => {
  await seed(prisma)
  organizerId = (await prisma.account.findUniqueOrThrow({ where: { email: 'organizador.a@example.com' } })).id
  participantId = (await prisma.account.findUniqueOrThrow({ where: { email: 'participante@example.com' } })).id
})
beforeEach(clear)
afterAll(async () => {
  await clear()
  await prisma.$disconnect()
})

function createEvent({ capacity = 5, status = 'published' as EventStatus, days = 30 } = {}) {
  const startsAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000)
  return prisma.event.create({
    data: { organizerId, name: 'Show', startsAt, location: 'Bar Central', capacity, priceCents: 10000, status },
  })
}

const buy = (eventId: string, cardNumber = '4000000000000003') =>
  service.purchase({ eventId, buyer: { channel: 'partner', buyerEmail: 'cliente@example.com' }, cardNumber })

describe('compra', () => {
  it('cria um ingresso pendente', async () => {
    const event = await createEvent({ capacity: 2 })

    const storefront = await service.purchase({
      eventId: event.id,
      buyer: { channel: 'storefront', accountId: participantId },
      cardNumber: '4000000000000003',
    })
    const partner = await buy(event.id)

    const stored = await prisma.ticket.findMany({ include: { payment: true }, orderBy: { channel: 'asc' } })
    expect(stored).toMatchObject([
      { channel: 'storefront', accountId: participantId, buyerEmail: null, status: 'pending', priceCents: 10000 },
      { channel: 'partner', accountId: null, buyerEmail: 'cliente@example.com', status: 'pending', priceCents: 10000 },
    ])
    for (const [result, ticket] of [[storefront, stored[0]], [partner, stored[1]]] as const) {
      expect(result).toEqual({ outcome: 'accepted', ticket: { id: ticket.id, code: ticket.code, status: 'pending' } })
      expect(ticket.code).toMatch(/^[A-Z0-9]{8}$/)
      expect(ticket.payment).toMatchObject({ approved: true, appliedAt: null })
    }
    expect(stored[0].code).not.toBe(stored[1].code)
  })

  it('gera outro código quando o primeiro já existe', async () => {
    const event = await createEvent()
    const codes = ['REPETIDO', 'REPETIDO', 'OUTRO123']
    const withCodes = createPurchaseService({ events, tickets, newCode: () => codes.shift()! })
    const input = { eventId: event.id, buyer: { channel: 'partner', buyerEmail: 'a@example.com' } as const }

    await withCodes.purchase({ ...input, cardNumber: '4000000000000001' })
    const second = await withCodes.purchase({ ...input, cardNumber: '4000000000000001' })

    expect(second).toMatchObject({ outcome: 'accepted', ticket: { code: 'OUTRO123' } })
    expect(await prisma.ticket.count()).toBe(2)
  })

  it('recusa sem criar ingresso', async () => {
    const published = await createEvent({ capacity: 1 })
    const draft = await createEvent({ status: 'draft' })
    const cancelled = await createEvent({ status: 'cancelled' })

    for (const card of ['400000000000001', '40000000000000011', '400000000000000a', '']) {
      expect(await buy(published.id, card)).toEqual({ outcome: 'invalid_card' })
    }
    for (const id of [draft.id, cancelled.id, 'inexistente']) {
      expect(await buy(id)).toEqual({ outcome: 'event_not_available' })
    }
    // O cartão é verificado antes do evento.
    expect(await buy(draft.id, '1')).toEqual({ outcome: 'invalid_card' })
    expect(await prisma.ticket.count()).toBe(0)

    await buy(published.id)
    expect(await buy(published.id)).toEqual({ outcome: 'sold_out' })
    expect(await prisma.ticket.count()).toBe(1)
    expect(await prisma.payment.count()).toBe(1)
  })

  it('ingresso pendente ocupa vaga', async () => {
    const event = await createEvent({ capacity: 2 })
    await buy(event.id)

    expect(await service.listOnSale()).toMatchObject([{ id: event.id, availableSeats: 1 }])
  })

  it('lista só os publicados, em ordem de início, contando pendentes e confirmados', async () => {
    const later = await createEvent({ capacity: 3, days: 60 })
    const sooner = await createEvent({ capacity: 4, days: 10 })
    await createEvent({ status: 'draft' })
    await createEvent({ status: 'cancelled' })
    for (let i = 0; i < 3; i++) await buy(later.id)
    const [first, second] = await prisma.ticket.findMany()
    await prisma.ticket.update({ where: { id: first.id }, data: { status: 'confirmed' } })
    await prisma.ticket.update({ where: { id: second.id }, data: { status: 'declined' } })

    expect(await service.listOnSale()).toMatchObject([
      { id: sooner.id, availableSeats: 4 },
      { id: later.id, availableSeats: 1 },
    ])
  })

  it('vende exatamente a lotação em compras simultâneas', async () => {
    for (let round = 0; round < 5; round++) {
      const event = await createEvent({ capacity: 5 })

      const results = await Promise.all(Array.from({ length: 30 }, () => buy(event.id, '4000000000000001')))

      expect(results.filter((result) => result.outcome === 'accepted')).toHaveLength(5)
      expect(results.filter((result) => result.outcome === 'sold_out')).toHaveLength(25)
      expect(await prisma.ticket.count({ where: { eventId: event.id } })).toBe(5)
    }
  })

  it('preço novo vale só para a compra seguinte', async () => {
    const event = await createEvent()
    const before = await buy(event.id)
    await prisma.event.update({ where: { id: event.id }, data: { priceCents: 15000 } })
    const after = await buy(event.id)

    const price = async (result: typeof before) => {
      if (result.outcome !== 'accepted') throw new Error(result.outcome)
      return (await prisma.ticket.findUniqueOrThrow({ where: { id: result.ticket.id } })).priceCents
    }
    expect(await price(before)).toBe(10000)
    expect(await price(after)).toBe(15000)
  })
})
