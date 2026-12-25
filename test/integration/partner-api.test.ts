import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { toBrasiliaDateTime } from '../../src/domain/event'
import { createPaymentRepository } from '../../src/repositories/payment-repository'
import { createPaymentService } from '../../src/services/payment-service'
import { PARTNER_API_KEY, startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>
let organizer: string

const clear = async () => {
  await app.prisma.ticket.deleteMany()
  await app.prisma.event.deleteMany()
}

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
  const form = { email: 'organizador.a@example.com', password: SEED_PASSWORD }
  organizer = (await app.request('/entrar', { form })).cookie
})
beforeEach(clear)
afterAll(async () => {
  await clear()
  await app.stop()
})

type ApiOptions = { body?: unknown; key?: string | null }

/** Chama a API. Com `body`, envia `POST`; texto vai como está. `key: null` omite a chave. */
async function api(path: string, { body, key = PARTNER_API_KEY }: ApiOptions = {}) {
  const res = await fetch(`${app.url}/api/partner${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', ...(key === null ? {} : { 'x-api-key': key }) },
    body: typeof body === 'string' || body === undefined ? body : JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

const startsAt = toBrasiliaDateTime(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))

/** Cria o evento pelas páginas de gestão, como o organizador faz. */
async function createEvent({ capacity = 5, publish = true } = {}) {
  const form = { name: 'Show', startsAt, location: 'Bar Central', capacity: String(capacity), price: '100,00' }
  const created = await app.request('/organizador/eventos', { form, cookie: organizer })
  expect(created.status).toBe(303)
  if (publish) await app.request(`${created.location}/publicar`, { form: {}, cookie: organizer })
  return created.location!.split('/').pop()!
}

const buy = (eventId: string, changes: Record<string, string> = {}) =>
  api(`/events/${eventId}/purchases`, {
    body: { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001', ...changes },
  })

const availableSeats = async () => (await api('/events')).body[0].availableSeats

describe('API de parceiros', () => {
  it('exige a chave nas três rotas', async () => {
    const id = await createEvent()
    const routes: [string, string?][] = [['/events'], [`/events/${id}/purchases`, '{'], ['/tickets/nao-existe']]

    for (const key of [null, 'chave-errada', '']) {
      for (const [path, body] of routes) {
        expect(await api(path, { body, key })).toEqual({ status: 401, body: { error: 'unauthorized' } })
      }
    }
  })

  it('lista os eventos à venda', async () => {
    await createEvent({ publish: false })
    const id = await createEvent()

    expect(await api('/events')).toEqual({
      status: 200,
      body: [{ id, name: 'Show', startsAt: `${startsAt}:00-03:00`, priceCents: 10000, availableSeats: 5 }],
    })
  })

  it('compra e consulta', async () => {
    const eventId = await createEvent({ capacity: 2 })

    const bought = await buy(eventId)

    expect(bought).toEqual({
      status: 202,
      body: { ticketId: expect.any(String), code: expect.stringMatching(/^[A-Z0-9]{8}$/), status: 'pending' },
    })
    const { ticketId, code } = bought.body
    expect(await app.prisma.ticket.findUniqueOrThrow({ where: { id: ticketId } })).toMatchObject({
      channel: 'partner',
      buyerEmail: 'ana@example.com',
      accountId: null,
    })
    expect(await availableSeats()).toBe(1)

    const ticket = { ticketId, code, eventId, checkedIn: false }
    expect(await api(`/tickets/${ticketId}`)).toEqual({ status: 200, body: { ...ticket, status: 'pending' } })

    const payments = createPaymentService({ payments: createPaymentRepository(app.prisma) })
    await payments.applyDuePayments(new Date(Date.now() + 60_000))

    expect(await api(`/tickets/${ticketId}`)).toEqual({ status: 200, body: { ...ticket, status: 'confirmed' } })
  })

  it('confere os erros na ordem do contrato', async () => {
    const draft = await createEvent({ publish: false })
    const full = await createEvent({ capacity: 1 })
    await buy(full)

    expect(await buy('nao-existe', { cardNumber: '123' })).toEqual({ status: 422, body: { error: 'invalid_request' } })
    for (const id of ['nao-existe', draft]) {
      expect(await buy(id)).toEqual({ status: 404, body: { error: 'event_not_available' } })
    }
    expect(await buy(full)).toEqual({ status: 409, body: { error: 'sold_out' } })
    expect(await app.prisma.ticket.count()).toBe(1)
  })

  it('recusa cada corpo inválido', async () => {
    const eventId = await createEvent()
    const valid = { buyerEmail: 'ana@example.com', cardNumber: '4000000000000001' }
    const bodies = [
      '{',
      '',
      '"texto"',
      {},
      { cardNumber: valid.cardNumber },
      { buyerEmail: valid.buyerEmail },
      { ...valid, buyerEmail: 'sem-arroba' },
      { ...valid, cardNumber: '123' },
      { ...valid, cardNumber: 4000000000000001 },
    ]

    for (const body of bodies) {
      const res = await api(`/events/${eventId}/purchases`, { body })
      expect(res, JSON.stringify(body)).toEqual({ status: 422, body: { error: 'invalid_request' } })
    }
    expect(await app.prisma.ticket.count()).toBe(0)
  })

  it('consulta ingresso da vitrine e ingresso inexistente', async () => {
    const eventId = await createEvent()
    const account = await app.prisma.account.findUniqueOrThrow({ where: { email: 'participante@example.com' } })
    const result = await app.purchases.purchase({
      eventId,
      buyer: { channel: 'storefront', accountId: account.id },
      cardNumber: '4000000000000001',
    })
    if (result.outcome !== 'accepted') throw new Error(result.outcome)
    const { id, code } = result.ticket

    expect(await api(`/tickets/${id}`)).toEqual({
      status: 200,
      body: { ticketId: id, code, eventId, status: 'pending', checkedIn: false },
    })
    expect(await api('/tickets/nao-existe')).toEqual({ status: 404, body: { error: 'ticket_not_found' } })
  })

  it('trata identificador com byte nulo como inexistente', async () => {
    expect(await api('/tickets/%00')).toEqual({ status: 404, body: { error: 'ticket_not_found' } })
    expect(await buy('%00')).toEqual({ status: 404, body: { error: 'event_not_available' } })
  })

  it('vende exatamente a lotação em chamadas simultâneas', async () => {
    for (let round = 0; round < 2; round++) {
      const eventId = await createEvent({ capacity: 5 })

      const statuses = (await Promise.all(Array.from({ length: 30 }, () => buy(eventId)))).map((res) => res.status)

      expect(statuses.filter((status) => status === 202)).toHaveLength(5)
      expect(statuses.filter((status) => status === 409)).toHaveLength(25)
      expect(await app.prisma.ticket.count({ where: { eventId } })).toBe(5)
    }
  })

  it('responde em JSON a um endereço que não existe', async () => {
    for (const path of ['/nada', '/tickets/%E0%A4%A']) {
      expect(await api(path)).toEqual({ status: 404, body: { error: 'not_found' } })
    }
  })
})
