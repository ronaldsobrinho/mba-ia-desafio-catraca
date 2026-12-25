import { PrismaClient, type TicketStatus } from '@prisma/client'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { seed } from '../../prisma/seed'
import { createEventRepository } from '../../src/repositories/event-repository'
import { createPaymentRepository } from '../../src/repositories/payment-repository'
import { createTicketRepository } from '../../src/repositories/ticket-repository'
import { createPaymentService } from '../../src/services/payment-service'
import { createPurchaseService } from '../../src/services/purchase-service'

const prisma = new PrismaClient()
const purchases = createPurchaseService({
  events: createEventRepository(prisma),
  tickets: createTicketRepository(prisma),
})
const payments = createPaymentService({ payments: createPaymentRepository(prisma) })

let eventId: string

const clear = async () => {
  await prisma.ticket.deleteMany()
  await prisma.event.deleteMany()
}

beforeAll(() => seed(prisma))
beforeEach(async () => {
  await clear()
  const { id: organizerId } = await prisma.account.findUniqueOrThrow({
    where: { email: 'organizador.a@example.com' },
  })
  const startsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  eventId = (
    await prisma.event.create({
      data: {
        organizerId,
        name: 'Show',
        startsAt,
        location: 'Bar Central',
        capacity: 20,
        priceCents: 10000,
        status: 'published',
      },
    })
  ).id
})
afterAll(async () => {
  await clear()
  await prisma.$disconnect()
})

async function buy(cardNumber: string): Promise<string> {
  const buyer = { channel: 'partner', buyerEmail: 'cliente@example.com' } as const
  const result = await purchases.purchase({ eventId, buyer, cardNumber })
  if (result.outcome !== 'accepted') throw new Error(result.outcome)
  return result.ticket.id
}

/** Depois do prazo de qualquer resposta. */
const later = () => new Date(Date.now() + 60_000)
const status = async (id: string) => (await prisma.ticket.findUniqueOrThrow({ where: { id } })).status
const freeSeats = async () => (await purchases.listOnSale())[0].availableSeats

describe('resposta do gateway', () => {
  it('aprovação confirma e recusa libera a vaga', async () => {
    const approved = await buy('4000000000000001')
    const declined = await buy('4000000000000002')
    expect(await freeSeats()).toBe(18)

    expect(await payments.applyDuePayments(later())).toBe(2)

    expect(await status(approved)).toBe('confirmed')
    expect(await status(declined)).toBe('declined')
    expect(await freeSeats()).toBe(19)
  })

  it('não aplica antes da hora', async () => {
    const id = await buy('4000000000000001')
    const { respondAt } = await prisma.payment.findUniqueOrThrow({ where: { ticketId: id } })

    expect(await payments.applyDuePayments(new Date(respondAt.getTime() - 1))).toBe(0)
    expect(await status(id)).toBe('pending')

    expect(await payments.applyDuePayments(respondAt)).toBe(1)
    expect(await status(id)).toBe('confirmed')
  })

  it.each<TicketStatus>(['cancelled', 'refunded', 'confirmed', 'declined'])(
    'descarta resposta de ingresso %s',
    async (current) => {
      // O cartão leva ao status contrário, quando há um.
      const id = await buy(current === 'declined' ? '4000000000000001' : '4000000000000002')
      await prisma.ticket.update({ where: { id }, data: { status: current } })

      expect(await payments.applyDuePayments(later())).toBe(1)
      expect(await payments.applyDuePayments(later())).toBe(0)

      expect(await status(id)).toBe(current)
      expect((await prisma.payment.findUniqueOrThrow({ where: { ticketId: id } })).appliedAt).not.toBeNull()
    },
  )

  it('aplica cada resposta uma vez com dois workers', async () => {
    for (let i = 0; i < 20; i++) await buy('4000000000000001')
    const now = later()

    const [first, second] = await Promise.all([payments.applyDuePayments(now), payments.applyDuePayments(now)])

    expect(first + second).toBe(20)
    expect(await prisma.ticket.count({ where: { status: 'confirmed' } })).toBe(20)
  })
})
