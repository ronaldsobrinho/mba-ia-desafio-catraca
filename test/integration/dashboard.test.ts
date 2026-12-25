import type { TicketStatus } from '@prisma/client'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { toBrasiliaDateTime } from '../../src/domain/event'
import { createEventRepository } from '../../src/repositories/event-repository'
import { createPaymentRepository } from '../../src/repositories/payment-repository'
import { createTicketRepository } from '../../src/repositories/ticket-repository'
import { createPaymentService } from '../../src/services/payment-service'
import { createPurchaseService } from '../../src/services/purchase-service'
import { startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>
let organizerA: string
let organizerB: string
let participant: string
let participantId: string

const login = async (email: string) =>
  (await app.request('/entrar', { form: { email, password: SEED_PASSWORD } })).cookie

const clear = async () => {
  await app.prisma.ticket.deleteMany()
  await app.prisma.event.deleteMany()
}

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
  organizerA = await login('organizador.a@example.com')
  organizerB = await login('organizador.b@example.com')
  participant = await login('participante@example.com')
  participantId = (await app.prisma.account.findUniqueOrThrow({ where: { email: 'participante@example.com' } })).id
})
beforeEach(clear)
afterAll(async () => {
  await clear()
  await app.stop()
})

const eventForm = (changes: Record<string, string> = {}) => ({
  name: 'Show do painel',
  startsAt: toBrasiliaDateTime(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
  location: 'Bar Central',
  capacity: '5',
  price: '100,00',
  ...changes,
})

async function publishedEvent(changes: Record<string, string> = {}) {
  const created = await app.request('/organizador/eventos', { form: eventForm(changes), cookie: organizerA })
  expect(created.status).toBe(303)
  const path = created.location!
  await app.request(`${path}/publicar`, { form: {}, cookie: organizerA })
  return { path, id: path.split('/').pop()! }
}

const save = (path: string, changes: Record<string, string>) =>
  app.request(path, { form: eventForm(changes), cookie: organizerA })

async function buy(eventId: string, channel: 'storefront' | 'partner' = 'partner') {
  const purchases = createPurchaseService({
    events: createEventRepository(app.prisma),
    tickets: createTicketRepository(app.prisma),
  })
  const result = await purchases.purchase({
    eventId,
    buyer:
      channel === 'storefront'
        ? { channel, accountId: participantId }
        : { channel, buyerEmail: 'cliente@example.com' },
    cardNumber: '4000000000000001',
  })
  if (result.outcome !== 'accepted') throw new Error(result.outcome)
  return result.ticket.id
}

/** Estado que nenhuma tela produz ainda: gravado direto no banco. */
const setTicket = (id: string, status: TicketStatus, checkedIn = false) =>
  app.prisma.ticket.update({ where: { id }, data: { status, checkedInAt: checkedIn ? new Date() : null } })

/** Pares de rótulo e valor da seção `Painel`, na ordem da página. */
function numbers(body: string): [string, string][] {
  const section = body.split('<h2>Painel</h2>')[1] ?? ''
  return [...section.matchAll(/<dt>(.*?)<\/dt><dd>(.*?)<\/dd>/g)].map((match) => [match[1], match[2]])
}

const expected = (values: [number, number, number, number, string, number]) =>
  ['Confirmados', 'Pendentes', 'Check-ins', 'Vagas disponíveis', 'Receita', 'Estornados'].map((label, i) => [
    label,
    String(values[i]),
  ])

const dashboard = async (path: string) => numbers((await app.request(path, { cookie: organizerA })).body)

describe('painel', () => {
  it('evento sem vendas', async () => {
    const { path } = await publishedEvent()

    expect(await dashboard(path)).toEqual(expected([0, 0, 0, 5, 'R$ 0,00', 0]))
  })

  it('soma os dois canais e os dois preços', async () => {
    const { path, id } = await publishedEvent({ capacity: '3' })
    await buy(id, 'storefront')
    await buy(id, 'partner')
    expect((await save(path, { capacity: '3', price: '150,00' })).status).toBe(303)
    await buy(id, 'partner')

    expect(await dashboard(path)).toEqual(expected([0, 3, 0, 0, 'R$ 0,00', 0]))

    const payments = createPaymentService({ payments: createPaymentRepository(app.prisma) })
    await payments.applyDuePayments(new Date(Date.now() + 60_000))

    expect(await dashboard(path)).toEqual(expected([3, 0, 0, 0, 'R$ 350,00', 0]))
  })

  it('cada status conta no número certo', async () => {
    const { path, id } = await publishedEvent({ capacity: '10' })
    // Com e sem check-in: só o do confirmado entra em Check-ins.
    const tickets: [TicketStatus, boolean][] = [
      ['pending', false],
      ['confirmed', true],
      ['confirmed', false],
      ['declined', false],
      ['cancelled', false],
      ['refunded', true],
      ['refunded', false],
    ]
    for (const [status, checkedIn] of tickets) await setTicket(await buy(id), status, checkedIn)

    expect(await dashboard(path)).toEqual(expected([2, 1, 1, 7, 'R$ 200,00', 2]))
  })

  it('evento cancelado não tem vaga', async () => {
    const { path, id } = await publishedEvent()
    await setTicket(await buy(id), 'refunded')
    await app.prisma.event.update({ where: { id }, data: { status: 'cancelled' } })

    const zeroSeats = expected([0, 0, 0, 0, 'R$ 0,00', 1])
    expect(await dashboard(path)).toEqual(zeroSeats)

    // A recusa da alteração mostra a mesma página, com o painel.
    const refused = await save(path, {})
    expect(refused.status).toBe(409)
    expect(numbers(refused.body)).toEqual(zeroSeats)
  })

  it('acompanha a lotação', async () => {
    const { path, id } = await publishedEvent()
    await setTicket(await buy(id), 'confirmed')
    expect(await dashboard(path)).toEqual(expected([1, 0, 0, 4, 'R$ 100,00', 0]))

    expect((await save(path, { capacity: '8' })).status).toBe(303)
    const after = expected([1, 0, 0, 7, 'R$ 100,00', 0])
    expect(await dashboard(path)).toEqual(after)

    // No formulário recusado, o painel segue os dados gravados, não os digitados.
    const rejected: Record<string, string>[] = [{ capacity: '20', name: '' }, { capacity: '0' }]
    for (const changes of rejected) {
      const refused = await save(path, changes)
      expect(refused.status).toBe(422)
      expect(numbers(refused.body)).toEqual(after)
    }
  })

  it('não aparece para quem não é dono', async () => {
    const { path, id } = await publishedEvent()
    await setTicket(await buy(id), 'confirmed')

    for (const [cookie, status] of [[organizerB, 404], [participant, 403], [undefined, 303]] as const) {
      const res = await app.request(path, { cookie })
      expect(res.status).toBe(status)
      for (const secret of ['Confirmados', 'Vagas disponíveis', 'Receita', 'Show do painel', 'R$ 100,00']) {
        expect(res.body).not.toContain(secret)
      }
    }
  })
})
