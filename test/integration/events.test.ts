import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { toBrasiliaDateTime } from '../../src/domain/event'
import { createEventRepository } from '../../src/repositories/event-repository'
import { createTicketRepository } from '../../src/repositories/ticket-repository'
import { createPurchaseService } from '../../src/services/purchase-service'
import { startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>
let organizerA: string
let organizerB: string
let participant: string

const login = async (email: string) =>
  (await app.request('/entrar', { form: { email, password: SEED_PASSWORD } })).cookie

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
  organizerA = await login('organizador.a@example.com')
  organizerB = await login('organizador.b@example.com')
  participant = await login('participante@example.com')
})
const clear = async () => {
  await app.prisma.ticket.deleteMany()
  await app.prisma.event.deleteMany()
}

beforeEach(clear)
afterAll(async () => {
  await clear()
  await app.stop()
})

const purchases = () =>
  createPurchaseService({
    events: createEventRepository(app.prisma),
    tickets: createTicketRepository(app.prisma),
  })
const buy = (eventId: string) =>
  purchases().purchase({
    eventId,
    buyer: { channel: 'partner', buyerEmail: 'cliente@example.com' },
    cardNumber: '4000000000000001',
  })

const DAY = 24 * 60 * 60 * 1000
const inDays = (days: number) => toBrasiliaDateTime(new Date(Date.now() + days * DAY))

const validForm = (changes: Record<string, string> = {}) => ({
  name: 'Show de teste',
  startsAt: inDays(30),
  location: 'Bar Central',
  capacity: '100',
  price: '150,00',
  ...changes,
})

async function createEvent(changes: Record<string, string> = {}, cookie = organizerA) {
  const res = await app.request('/organizador/eventos', { form: validForm(changes), cookie })
  expect(res.status).toBe(303)
  return { path: res.location!, id: res.location!.split('/').pop()! }
}

const stored = (id: string) => app.prisma.event.findUniqueOrThrow({ where: { id } })
const publish = (path: string, cookie = organizerA) => app.request(`${path}/publicar`, { form: {}, cookie })

const invalid: [string, string, string][] = [
  ['name', '  ', 'Informe o nome'],
  ['location', '', 'Informe o local'],
  ['startsAt', '', 'Informe a data e a hora de início'],
  ['startsAt', inDays(-1), 'A data de início precisa estar no futuro'],
  ['capacity', '0', 'A lotação precisa ser um número inteiro a partir de 1'],
  ['capacity', '1,5', 'A lotação precisa ser um número inteiro a partir de 1'],
  ['capacity', '3000000000', 'Informe um valor menor'],
  ['price', '0', 'O preço precisa ser maior que zero'],
  ['price', '-10', 'O preço precisa ser maior que zero'],
  ['price', '1,999', 'Informe o preço em reais, com até 2 casas decimais'],
]

describe('eventos', () => {
  it('cria em rascunho e abre a gestão', async () => {
    const startsAt = inDays(30)
    const { path, id } = await createEvent({ name: ' Show de teste ', startsAt, price: '1.234,56' })
    expect(path).toBe(`/organizador/eventos/${id}`)

    const account = await app.prisma.account.findUniqueOrThrow({ where: { email: 'organizador.a@example.com' } })
    expect(await stored(id)).toMatchObject({
      organizerId: account.id,
      name: 'Show de teste',
      startsAt: new Date(`${startsAt}:00-03:00`),
      location: 'Bar Central',
      capacity: 100,
      priceCents: 123456,
      status: 'draft',
    })

    const page = await app.request(path, { cookie: organizerA })
    expect(page.status).toBe(200)
    expect(page.body).toContain('<h1>Show de teste</h1>')
    expect(page.body).toContain('<strong>rascunho</strong>')
    expect(page.body).toContain('R$ 1.234,56')
    expect(page.body).toContain(`value="${startsAt}"`)
    expect(page.body).toContain('value="1.234,56"')
    expect(page.body).toContain('>Publicar</button>')
  })

  it.each(invalid)('recusa criação inválida: %s = "%s"', async (field, value, message) => {
    const form = validForm({ [field]: value })
    const res = await app.request('/organizador/eventos', { form, cookie: organizerA })

    expect(res.status).toBe(422)
    expect(res.body).toContain(`<p class="error" id="${field}-error">${message}</p>`)
    for (const typed of Object.values(form)) expect(res.body).toContain(`value="${typed}"`)
    expect(await app.prisma.event.count()).toBe(0)
  })

  it('edita rascunho e publicado', async () => {
    const { path, id } = await createEvent()

    for (const [status, name] of [['draft', 'Nome do rascunho'], ['published', 'Nome do publicado']] as const) {
      if (status === 'published') await publish(path)
      const form = validForm({ name, capacity: '3', price: '200' })
      const res = await app.request(path, { form, cookie: organizerA })

      expect(res).toMatchObject({ status: 303, location: path })
      expect(await stored(id)).toMatchObject({ name, capacity: 3, priceCents: 20000, status })
    }
  })

  it('recusa edição com início no passado', async () => {
    const { path, id } = await createEvent()
    const before = await stored(id)

    const form = validForm({ name: 'Outro nome', startsAt: inDays(-1) })
    const res = await app.request(path, { form, cookie: organizerA })

    expect(res.status).toBe(422)
    expect(res.body).toContain('A data de início precisa estar no futuro')
    expect(res.body).toContain('value="Outro nome"')
    expect(await stored(id)).toEqual(before)
  })

  it('recusa lotação menor que as vagas ocupadas', async () => {
    const { path, id } = await createEvent({ capacity: '2' })
    await publish(path)
    await buy(id)
    await buy(id)
    const before = await stored(id)

    const res = await app.request(path, { form: validForm({ name: 'Outro nome', capacity: '1' }), cookie: organizerA })

    expect(res.status).toBe(422)
    expect(res.body).toContain(
      '<p class="error" id="capacity-error">A lotação não pode ser menor que as vagas ocupadas</p>',
    )
    expect(res.body).toContain('value="Outro nome"')
    expect(await stored(id)).toEqual(before)

    for (const capacity of ['2', '3']) {
      const accepted = await app.request(path, { form: validForm({ capacity }), cookie: organizerA })
      expect(accepted.status).toBe(303)
      expect((await stored(id)).capacity).toBe(Number(capacity))
    }
    expect((await buy(id)).outcome).toBe('accepted')
    expect((await buy(id)).outcome).toBe('sold_out')
  })

  it('redução e compras simultâneas não passam da lotação', async () => {
    for (let round = 0; round < 5; round++) {
      const { path, id } = await createEvent({ capacity: '10' })
      await publish(path)

      const edit = app.request(path, { form: validForm({ capacity: '3' }), cookie: organizerA })
      const [res] = await Promise.all([edit, ...Array.from({ length: 10 }, () => buy(id))])

      const { capacity } = await stored(id)
      expect(capacity).toBe(res.status === 303 ? 3 : 10)
      expect(await app.prisma.ticket.count({ where: { eventId: id } })).toBeLessThanOrEqual(capacity)
    }
  })

  it('publica o rascunho', async () => {
    const { path, id } = await createEvent()

    for (let attempt = 0; attempt < 2; attempt++) {
      expect(await publish(path)).toMatchObject({ status: 303, location: path })
      expect((await stored(id)).status).toBe('published')
    }

    const page = await app.request(path, { cookie: organizerA })
    expect(page.body).toContain('<strong>publicado</strong>')
    expect(page.body).not.toContain('>Publicar</button>')
  })

  it('não altera evento cancelado', async () => {
    const { path, id } = await createEvent()
    await app.prisma.event.update({ where: { id }, data: { status: 'cancelled' } })
    const before = await stored(id)

    const edit = await app.request(path, { form: validForm({ name: 'Outro nome' }), cookie: organizerA })
    // A situação do evento é verificada antes dos campos.
    const invalidEdit = await app.request(path, { form: validForm({ name: '' }), cookie: organizerA })

    for (const res of [edit, invalidEdit, await publish(path)]) {
      expect(res.status).toBe(409)
      expect(res.body).toContain('Evento cancelado não pode ser alterado')
    }
    expect(await stored(id)).toEqual(before)

    const page = await app.request(path, { cookie: organizerA })
    expect(page.status).toBe(200)
    expect(page.body).toContain('<strong>cancelado</strong>')
    expect(page.body).toContain('Bar Central')
    // Sem edição nem publicação; o check-in continua na página.
    expect(page.body).not.toContain(`action="${path}"`)
    expect(page.body).not.toContain(`action="${path}/publicar"`)
  })

  it('lista só os eventos do organizador', async () => {
    const empty = await app.request('/organizador', { cookie: organizerA })
    expect(empty.body).toContain('Nenhum evento')
    expect(empty.body).toContain('Novo evento')

    const later = await createEvent({ name: 'Depois', startsAt: inDays(60) })
    const sooner = await createEvent({ name: 'Antes', startsAt: inDays(10) })
    await createEvent({ name: 'Festa do B' }, organizerB)

    const listA = (await app.request('/organizador', { cookie: organizerA })).body
    expect(listA).toContain(`<a href="${later.path}">Depois</a>`)
    expect(listA.indexOf(sooner.path)).toBeLessThan(listA.indexOf(later.path))
    expect(listA).not.toContain('Festa do B')

    const listB = (await app.request('/organizador', { cookie: organizerB })).body
    expect(listB).toContain('Festa do B')
    expect(listB).not.toContain('Antes')
    expect(listB).not.toContain('Depois')
  })

  it('esconde o evento de quem não é dono', async () => {
    const { path, id } = await createEvent({ name: 'Nome reservado' })
    const before = await stored(id)
    const form = validForm({ name: 'Outro nome' })

    const attempts = (cookie?: string) =>
      Promise.all([
        app.request(path, { cookie }),
        app.request(path, { form, cookie }),
        app.request(`${path}/publicar`, { form: {}, cookie }),
      ])

    const asB = await attempts(organizerB)
    for (const res of asB) {
      expect(res.status).toBe(404)
      expect(res.body).toContain('Evento não encontrado')
    }
    const asParticipant = await attempts(participant)
    for (const res of asParticipant) expect(res.status).toBe(403)
    const asVisitor = await attempts()
    for (const res of asVisitor) expect(res).toMatchObject({ status: 303, location: '/entrar' })

    for (const res of [...asB, ...asParticipant, ...asVisitor]) {
      for (const secret of ['Nome reservado', 'Bar Central', '150,00']) expect(res.body).not.toContain(secret)
    }
    expect(await stored(id)).toEqual(before)

    const missing = await app.request('/organizador/eventos/inexistente', { cookie: organizerA })
    expect(missing.status).toBe(404)
  })
})
