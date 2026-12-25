import type { TicketStatus } from '@prisma/client'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { toBrasiliaDateTime } from '../../src/domain/event'
import { startApp } from './support'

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
})
