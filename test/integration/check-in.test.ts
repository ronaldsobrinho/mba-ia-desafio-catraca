import type { EventStatus, TicketStatus } from '@prisma/client'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { createEventRepository } from '../../src/repositories/event-repository'
import { createPaymentRepository } from '../../src/repositories/payment-repository'
import { createTicketRepository } from '../../src/repositories/ticket-repository'
import { createPaymentService } from '../../src/services/payment-service'
import { createPurchaseService } from '../../src/services/purchase-service'
import { startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>
let organizerId: string
let cookie: string

const login = async (email: string) =>
  (await app.request('/entrar', { form: { email, password: SEED_PASSWORD } })).cookie

const clear = async () => {
  await app.prisma.ticket.deleteMany()
  await app.prisma.event.deleteMany()
}

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
  organizerId = (await app.prisma.account.findUniqueOrThrow({ where: { email: 'organizador.a@example.com' } })).id
  cookie = await login('organizador.a@example.com')
})
beforeEach(clear)
afterAll(async () => {
  await clear()
  await app.stop()
})

function createEvent(status: EventStatus = 'published') {
  const startsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
  return app.prisma.event.create({
    data: { organizerId, name: 'Show', startsAt, location: 'Bar Central', capacity: 20, priceCents: 10000, status },
  })
}

function createTicket(eventId: string, code: string, status: TicketStatus = 'confirmed') {
  return app.prisma.ticket.create({
    data: { eventId, code, status, channel: 'partner', buyerEmail: 'cliente@example.com', priceCents: 10000 },
  })
}

const stored = (code: string) => app.prisma.ticket.findUniqueOrThrow({ where: { code } })
const checkedIn = () => app.prisma.ticket.count({ where: { checkedInAt: { not: null } } })
const checkIn = (eventId: string, code: string, session = cookie) =>
  app.request(`/organizador/eventos/${eventId}/check-in`, { form: { code }, cookie: session })

async function expectMessage(eventId: string, code: string, message: string) {
  const res = await checkIn(eventId, code)
  expect(res.status).toBe(200)
  expect(res.body).toContain(`<p role="status"><strong>${message}</strong></p>`)
}

describe('check-in', () => {
  it('não confirma antes do gateway e libera depois', async () => {
    const event = await createEvent()
    const purchases = createPurchaseService({
      events: createEventRepository(app.prisma),
      tickets: createTicketRepository(app.prisma),
    })
    const bought = await purchases.purchase({
      eventId: event.id,
      buyer: { channel: 'partner', buyerEmail: 'cliente@example.com' },
      cardNumber: '4000000000000001',
    })
    if (bought.outcome !== 'accepted') throw new Error(bought.outcome)
    const { code } = bought.ticket

    await expectMessage(event.id, code, 'Ingresso não confirmado')
    expect(await checkedIn()).toBe(0)

    const payments = createPaymentService({ payments: createPaymentRepository(app.prisma) })
    await payments.applyDuePayments(new Date(Date.now() + 60_000))

    const before = Date.now()
    // Como digitado na porta: minúsculas e espaços nas pontas.
    await expectMessage(event.id, `  ${code.toLowerCase()} `, 'Entrada liberada')

    const ticket = await stored(code)
    expect(ticket.status).toBe('confirmed')
    expect(ticket.checkedInAt!.getTime()).toBeGreaterThanOrEqual(before)
    expect(ticket.checkedInAt!.getTime()).toBeLessThanOrEqual(Date.now())
  })

  it('libera uma vez só', async () => {
    const event = await createEvent()
    await createTicket(event.id, 'AAAA1111')

    await expectMessage(event.id, 'AAAA1111', 'Entrada liberada')
    const first = (await stored('AAAA1111')).checkedInAt
    await expectMessage(event.id, 'AAAA1111', 'Ingresso já utilizado')

    expect((await stored('AAAA1111')).checkedInAt).toEqual(first)
  })

  it('libera um de vários check-ins simultâneos', async () => {
    const event = await createEvent()
    for (let round = 0; round < 5; round++) {
      const code = `SIMULT0${round}`
      await createTicket(event.id, code)

      const responses = await Promise.all(Array.from({ length: 10 }, () => checkIn(event.id, code)))

      expect(responses.filter((res) => res.body.includes('Entrada liberada'))).toHaveLength(1)
      expect(responses.filter((res) => res.body.includes('Ingresso já utilizado'))).toHaveLength(9)
    }
  })

  it('recusa código inexistente e de outro evento', async () => {
    const event = await createEvent()
    await createTicket((await createEvent()).id, 'OUTRO123')

    await expectMessage(event.id, 'ZZZZZZZZ', 'Ingresso inválido para este evento')
    await expectMessage(event.id, 'OUTRO123', 'Ingresso inválido para este evento')

    expect(await checkedIn()).toBe(0)
  })

  it('recusa código vazio', async () => {
    const event = await createEvent()
    await createTicket(event.id, 'AAAA1111')

    for (const code of ['', '   ']) {
      const res = await checkIn(event.id, code)
      expect(res.status).toBe(422)
      expect(res.body).toContain('Informe o código do ingresso')
    }
    expect(await checkedIn()).toBe(0)
  })

  it('responde em evento cancelado', async () => {
    const event = await createEvent('cancelled')
    await createTicket(event.id, 'AAAA1111')

    await expectMessage(event.id, 'AAAA1111', 'Evento cancelado')
    await expectMessage(event.id, 'ZZZZZZZZ', 'Ingresso inválido para este evento')

    expect(await checkedIn()).toBe(0)
  })

  it('não atende quem não é dono', async () => {
    const event = await createEvent()
    await createTicket(event.id, 'AAAA1111')

    const other = await checkIn(event.id, 'AAAA1111', await login('organizador.b@example.com'))
    expect(other.status).toBe(404)
    expect(other.body).toContain('Evento não encontrado')
    expect(other.body).not.toContain('Código do ingresso')

    const participant = await checkIn(event.id, 'AAAA1111', await login('participante@example.com'))
    expect(participant.status).toBe(403)
    expect(participant.body).toContain('Acesso não permitido')

    expect(await checkIn(event.id, 'AAAA1111', '')).toMatchObject({ status: 303, location: '/entrar' })
    expect((await checkIn('inexistente', 'AAAA1111')).status).toBe(404)
    expect(await checkedIn()).toBe(0)
  })

  it('volta para a página de gestão pelo endereço do envio', async () => {
    const event = await createEvent()

    const res = await app.request(`/organizador/eventos/${event.id}/check-in`, { cookie })

    expect(res).toMatchObject({ status: 303, location: `/organizador/eventos/${event.id}` })
  })

  it('responde com o painel já contando a entrada', async () => {
    const event = await createEvent()
    await createTicket(event.id, 'PAINEL01')

    const res = await checkIn(event.id, 'PAINEL01')
    expect(res.body).toContain('Entrada liberada')
    expect(res.body).toContain('<dt>Check-ins</dt><dd>1</dd>')
    expect(res.body).toContain('<dt>Confirmados</dt><dd>1</dd>')
  })
})
