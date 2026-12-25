import type { TicketStatus } from '@prisma/client'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { toBrasiliaDateTime } from '../../src/domain/event'
import { createPaymentRepository } from '../../src/repositories/payment-repository'
import { createPaymentService } from '../../src/services/payment-service'
import { PARTNER_API_KEY, startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>
let organizer: string
let otherOrganizer: string
let participant: string

const clear = async () => {
  await app.prisma.ticket.deleteMany()
  await app.prisma.event.deleteMany()
}

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
  const signIn = async (email: string) =>
    (await app.request('/entrar', { form: { email, password: SEED_PASSWORD } })).cookie
  organizer = await signIn('organizador.a@example.com')
  otherOrganizer = await signIn('organizador.b@example.com')
  participant = await signIn('participante@example.com')
})
beforeEach(clear)
afterAll(async () => {
  await clear()
  await app.stop()
})

const startsAt = toBrasiliaDateTime(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000))
const eventForm = { name: 'Show', startsAt, location: 'Bar Central', capacity: '50', price: '100,00' }

/** Cria o evento pelas páginas de gestão, como o organizador faz. */
async function createEvent({ publish = true } = {}) {
  const created = await app.request('/organizador/eventos', { form: eventForm, cookie: organizer })
  expect(created.status).toBe(303)
  if (publish) await app.request(`${created.location}/publicar`, { form: {}, cookie: organizer })
  return created.location!.split('/').pop()!
}

const pagePath = (eventId: string) => `/organizador/eventos/${eventId}`
const cancel = (eventId: string, cookie = organizer) =>
  app.request(`${pagePath(eventId)}/cancelar`, { form: {}, cookie })

async function buy(eventId: string, cardNumber = '4000000000000001') {
  const buyer = { channel: 'partner', buyerEmail: 'ana@example.com' } as const
  const result = await app.purchases.purchase({ eventId, buyer, cardNumber })
  if (result.outcome !== 'accepted') throw new Error(result.outcome)
  return result.ticket
}

async function buyWithStatus(eventId: string, status: TicketStatus) {
  const ticket = await buy(eventId)
  await app.prisma.ticket.update({ where: { id: ticket.id }, data: { status } })
  return ticket
}

const eventStatus = async (id: string) => (await app.prisma.event.findUniqueOrThrow({ where: { id } })).status
const ticketStatus = async (id: string) => (await app.prisma.ticket.findUniqueOrThrow({ where: { id } })).status

/** Aplica as respostas como se o prazo de todas já tivesse passado. */
const answerGateway = () =>
  createPaymentService({ payments: createPaymentRepository(app.prisma) }).applyDuePayments(
    new Date(Date.now() + 60_000),
  )

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function api(path: string, body?: unknown) {
  const res = await fetch(`${app.url}/api/partner${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': PARTNER_API_KEY },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  return { status: res.status, body: await res.json() }
}

const apiBuy = (eventId: string, cardNumber = '4000000000000001') =>
  api(`/events/${eventId}/purchases`, { buyerEmail: 'ana@example.com', cardNumber })

const openTickets = (eventId: string) =>
  app.prisma.ticket.count({ where: { eventId, status: { in: ['pending', 'confirmed'] } } })

describe('cancelamento de evento', () => {
  it('pede confirmação e cancela', async () => {
    const eventId = await createEvent()
    const link = `href="${pagePath(eventId)}/cancelar"`
    expect((await app.request(pagePath(eventId), { cookie: organizer })).body).toContain(link)

    const confirmation = await app.request(`${pagePath(eventId)}/cancelar`, { cookie: organizer })

    expect(confirmation.status).toBe(200)
    expect(confirmation.body).toContain('Esta ação não pode ser desfeita')
    expect(confirmation.body).toContain('Confirmar cancelamento')
    expect(confirmation.body).toContain('Voltar')
    expect(await eventStatus(eventId)).toBe('published')

    expect(await cancel(eventId)).toMatchObject({ status: 303, location: pagePath(eventId) })

    expect(await eventStatus(eventId)).toBe('cancelled')
    const page = (await app.request(pagePath(eventId), { cookie: organizer })).body
    expect(page).toContain('<strong>cancelado</strong>')
    for (const action of ['Salvar', 'Publicar', 'Cancelar evento']) expect(page).not.toContain(action)
  })

  it('muda os ingressos conforme o status', async () => {
    const eventId = await createEvent()
    const otherId = await createEvent()
    const changes: [TicketStatus, TicketStatus][] = [
      ['pending', 'cancelled'],
      ['confirmed', 'refunded'],
      ['declined', 'declined'],
    ]
    const tickets = []
    for (const [before] of changes) tickets.push(await buyWithStatus(eventId, before))
    const checkedInAt = new Date()
    await app.prisma.ticket.update({ where: { id: tickets[1].id }, data: { checkedInAt } })
    const untouched = await buyWithStatus(otherId, 'confirmed')

    await cancel(eventId)

    for (const [index, [, after]] of changes.entries()) expect(await ticketStatus(tickets[index].id)).toBe(after)
    expect(await app.prisma.ticket.findUniqueOrThrow({ where: { id: tickets[1].id } })).toMatchObject({ checkedInAt })
    expect(await ticketStatus(untouched.id)).toBe('confirmed')
    expect(await eventStatus(otherId)).toBe('published')
  })

  it('recusa rascunho, cancelado e quem não é dono', async () => {
    const draft = await createEvent({ publish: false })
    const cancelled = await createEvent()
    await cancel(cancelled)
    const published = await createEvent()
    const ticket = await buyWithStatus(published, 'confirmed')

    const refusals = [
      { id: draft, cookie: organizer, status: 409, text: 'Só evento publicado pode ser cancelado' },
      { id: cancelled, cookie: organizer, status: 409, text: 'Evento cancelado não pode ser alterado' },
      { id: published, cookie: otherOrganizer, status: 404, text: 'Evento não encontrado' },
      { id: 'nao-existe', cookie: organizer, status: 404, text: 'Evento não encontrado' },
      { id: published, cookie: participant, status: 403, text: 'Acesso não permitido' },
    ]
    for (const { id, cookie, status, text } of refusals) {
      for (const form of [undefined, {}]) {
        const res = await app.request(`${pagePath(id)}/cancelar`, { form, cookie })
        expect(res.status).toBe(status)
        expect(res.body).toContain(text)
      }
    }
    for (const form of [undefined, {}]) {
      expect((await app.request(`${pagePath(published)}/cancelar`, { form })).status).toBe(303)
    }

    expect(await eventStatus(draft)).toBe('draft')
    expect(await eventStatus(published)).toBe('published')
    expect(await ticketStatus(ticket.id)).toBe('confirmed')
  })

  it('recusa edição e publicação depois do cancelamento', async () => {
    const eventId = await createEvent()
    await cancel(eventId)
    const before = await app.prisma.event.findUniqueOrThrow({ where: { id: eventId } })

    const edited = await app.request(pagePath(eventId), { form: { ...eventForm, name: 'Outro' }, cookie: organizer })
    const published = await app.request(`${pagePath(eventId)}/publicar`, { form: {}, cookie: organizer })

    for (const res of [edited, published]) {
      expect(res.status).toBe(409)
      expect(res.body).toContain('Evento cancelado não pode ser alterado')
    }
    expect(await app.prisma.event.findUniqueOrThrow({ where: { id: eventId } })).toEqual(before)
  })

  it('ignora a resposta do gateway que chega depois', async () => {
    const eventId = await createEvent()
    const approved = await buy(eventId, '4000000000000003')
    const declined = await buy(eventId, '4000000000000004')
    await cancel(eventId)

    expect(await answerGateway()).toBe(2)

    for (const { id } of [approved, declined]) expect(await ticketStatus(id)).toBe('cancelled')
  })

  it('compras simultâneas não sobrevivem ao cancelamento', async () => {
    for (let round = 0; round < 3; round++) {
      const eventId = await createEvent()
      const purchases = Array.from({ length: 10 }, () => apiBuy(eventId))
      // Cancela com parte das compras já gravada e o resto a caminho.
      await Promise.race(purchases)
      let cancelled = false
      const cancellation = cancel(eventId).finally(() => (cancelled = true))
      // Compras chegando durante todo o cancelamento, e mais uma depois dele.
      while (!cancelled) {
        purchases.push(apiBuy(eventId))
        await sleep(2)
      }
      purchases.push(apiBuy(eventId))
      const responses = await Promise.all(purchases)

      expect((await cancellation).status).toBe(303)
      const refused = responses.filter((res) => res.status !== 202)
      // Houve compra dos dois lados do cancelamento.
      expect(refused.length).toBeGreaterThan(0)
      expect(refused.length).toBeLessThan(responses.length)
      for (const res of refused) {
        expect(res).toEqual({ status: 404, body: { error: 'event_not_available' } })
      }
      expect(await openTickets(eventId)).toBe(0)
    }
  })

  it('resposta do gateway simultânea não confirma', async () => {
    for (let round = 0; round < 5; round++) {
      const eventId = await createEvent()
      for (let i = 0; i < 20; i++) await buy(eventId)

      const answers = answerGateway()
      // Um atraso diferente por rodada, para o cancelamento cair em pontos variados.
      await sleep(round * 5)
      const [, cancellation] = await Promise.all([answers, cancel(eventId)])

      expect(cancellation.status).toBe(303)
      expect(await openTickets(eventId)).toBe(0)
    }
  })

  it('estorna o ingresso confirmado enquanto o cancelamento esperava por ele', async () => {
    const eventId = await createEvent()
    const { id } = await buy(eventId)
    let cancellation!: ReturnType<typeof cancel>

    // Faz o papel do worker: confirma e só grava depois que o cancelamento está esperando a linha.
    await app.prisma.$transaction(async (tx) => {
      await tx.ticket.update({ where: { id }, data: { status: 'confirmed' } })
      cancellation = cancel(eventId)
      await expect
        .poll(async () => {
          const [{ waiting }] = await app.prisma.$queryRaw<{ waiting: number }[]>`
            SELECT count(*)::int AS waiting FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`
          return waiting
        })
        .toBeGreaterThan(0)
    })

    expect((await cancellation).status).toBe(303)
    expect(await ticketStatus(id)).toBe('refunded')
  })

  it('reflete na vitrine, em Meus ingressos, na API, no check-in e no painel', async () => {
    const eventId = await createEvent()
    await app.request(`/eventos/${eventId}/comprar`, {
      form: { cardNumber: '4000000000000001' },
      cookie: participant,
    })
    const fromStorefront = await app.prisma.ticket.findFirstOrThrow({ where: { eventId } })
    const fromApi = (await apiBuy(eventId)).body
    await answerGateway()
    const pending = (await apiBuy(eventId, '4000000000000003')).body
    const checkIn = () =>
      app.request(`${pagePath(eventId)}/check-in`, { form: { code: fromStorefront.code }, cookie: organizer })
    expect((await checkIn()).body).toContain('Entrada liberada')

    await cancel(eventId)

    expect((await app.request('/')).body).not.toContain(`/eventos/${eventId}/comprar`)

    const mine = (await app.request('/meus-ingressos', { cookie: participant })).body
    expect(mine).toContain('<strong>estornado</strong>')

    expect(await api('/events')).toEqual({ status: 200, body: [] })
    expect(await apiBuy(eventId)).toEqual({ status: 404, body: { error: 'event_not_available' } })
    expect((await api(`/tickets/${fromApi.ticketId}`)).body.status).toBe('refunded')
    expect((await api(`/tickets/${pending.ticketId}`)).body.status).toBe('cancelled')

    const refused = (await checkIn()).body
    expect(refused).toContain('<strong>Evento cancelado</strong>')

    const panel = refused.split('<h2>Painel</h2>')[1]
    const numbers = [...panel.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((match) => [match[1], match[2]])
    expect(Object.fromEntries(numbers)).toEqual({
      Confirmados: '0',
      Pendentes: '0',
      'Check-ins': '0',
      'Vagas disponíveis': '0',
      Receita: expect.stringMatching(/^R\$\s0,00$/),
      Estornados: '2',
    })
  })
})
