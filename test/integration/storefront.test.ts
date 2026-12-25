import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { createPaymentRepository } from '../../src/repositories/payment-repository'
import { createPaymentService } from '../../src/services/payment-service'
import { startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>
let organizer: string
let participant: string

const clear = async () => {
  await app.prisma.ticket.deleteMany()
  await app.prisma.event.deleteMany()
}

const login = async (email: string) => (await app.request('/entrar', { form: { email, password: SEED_PASSWORD } })).cookie

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
  organizer = await login('organizador.a@example.com')
  participant = await login('participante@example.com')
})
beforeEach(() => clear())
afterAll(async () => {
  await clear()
  await app.stop()
})

/** Cria pela tela de gestão, para provar que o dado da gestão chega à vitrine. */
async function createEvent({ name = 'Show de Jazz', capacity = '5', publish = true } = {}) {
  const form = { name, startsAt: '2099-01-25T20:00', location: 'Bar Central', capacity, price: '100' }
  const created = await app.request('/organizador/eventos', { form, cookie: organizer })
  const id = created.location!.split('/').at(-1)!
  if (publish) await app.request(`/organizador/eventos/${id}/publicar`, { form: {}, cookie: organizer })
  return id
}

const buy = (eventId: string, cardNumber = '4000000000000001', cookie = participant) =>
  app.request(`/eventos/${eventId}/comprar`, { form: { cardNumber }, cookie })

const answerGateway = () =>
  createPaymentService({ payments: createPaymentRepository(app.prisma) }).applyDuePayments(new Date(Date.now() + 60_000))

describe('vitrine', () => {
  it('mostra só eventos publicados', async () => {
    expect((await app.request('/')).body).toContain('Nenhum evento à venda')

    const published = await createEvent({ name: 'Show publicado' })
    await createEvent({ name: 'Show rascunho', publish: false })

    const res = await app.request('/')
    expect(res.status).toBe(200)
    for (const text of ['Show publicado', '25/01/2099 20:00', 'Bar Central', 'R$ 100,00']) {
      expect(res.body).toContain(text)
    }
    expect(res.body).toContain(`href="/eventos/${published}/comprar"`)
    expect(res.body).not.toContain('Show rascunho')
  })

  it('não oferece a compra ao organizador', async () => {
    await createEvent()

    const res = await app.request('/', { cookie: organizer })
    expect(res.body).toContain('Show de Jazz')
    expect(res.body).not.toContain('Comprar')
  })
})

const myTickets = async (cookie = participant) => (await app.request('/meus-ingressos', { cookie })).body

describe('meus ingressos', () => {
  it('compra e mostra em Meus ingressos', async () => {
    expect(await myTickets()).toContain('Nenhum ingresso')
    const id = await createEvent()

    await buy(id)
    const { code } = await app.prisma.ticket.findFirstOrThrow()
    for (const text of ['Show de Jazz', 'pendente', code]) expect(await myTickets()).toContain(text)

    await answerGateway()

    for (const text of ['Show de Jazz', 'confirmado', code]) expect(await myTickets()).toContain(text)
  })

  it('mostra só os ingressos da conta', async () => {
    const registered = await app.request('/cadastro', {
      form: { name: 'Outra conta', email: `outra-${Date.now()}@example.com`, password: SEED_PASSWORD },
    })
    const other = registered.cookie
    await buy(await createEvent({ name: 'Show de um' }))
    await buy(await createEvent({ name: 'Show do outro' }), '4000000000000001', other)
    const codeOf = async (name: string) =>
      (await app.prisma.ticket.findFirstOrThrow({ where: { event: { name } } })).code

    const mine = await myTickets()
    const theirs = await myTickets(other)

    expect(mine).toContain('Show de um')
    expect(mine).toContain(await codeOf('Show de um'))
    expect(mine).not.toContain('Show do outro')
    expect(mine).not.toContain(await codeOf('Show do outro'))
    expect(theirs).toContain('Show do outro')
    expect(theirs).toContain(await codeOf('Show do outro'))
    expect(theirs).not.toContain('Show de um')
    expect(theirs).not.toContain(await codeOf('Show de um'))
  })

  it('exige participante e tem link só para ele', async () => {
    expect(await app.request('/meus-ingressos')).toMatchObject({ status: 303, location: '/entrar' })
    const refused = await app.request('/meus-ingressos', { cookie: organizer })
    expect(refused.status).toBe(403)
    expect(refused.body).toContain('Acesso não permitido')

    const link = 'href="/meus-ingressos"'
    expect((await app.request('/', { cookie: participant })).body).toContain(link)
    expect((await app.request('/', { cookie: organizer })).body).not.toContain(link)
    expect((await app.request('/')).body).not.toContain(link)
  })
})

describe('compra', () => {
  it('leva o visitante à entrada', async () => {
    const id = await createEvent()

    expect(await app.request(`/eventos/${id}/comprar`)).toMatchObject({ status: 303, location: '/entrar' })
    expect(await buy(id, '4000000000000001', '')).toMatchObject({ status: 303, location: '/entrar' })
    expect(await app.prisma.ticket.count()).toBe(0)
  })

  it('mostra o formulário do cartão', async () => {
    const id = await createEvent()

    const res = await app.request(`/eventos/${id}/comprar`, { cookie: participant })
    expect(res.status).toBe(200)
    expect(res.body).toContain('Número do cartão')
    expect(res.body).toContain('name="cardNumber"')
  })

  it('mostra esgotado', async () => {
    const id = await createEvent({ capacity: '1' })
    expect(await buy(id, '4000000000000004')).toMatchObject({ status: 303, location: '/meus-ingressos' })

    for (const path of ['/', `/eventos/${id}/comprar`]) {
      const res = await app.request(path, { cookie: participant })
      expect(res.body).toContain('Ingressos esgotados')
      expect(res.body).not.toContain('Comprar')
    }
    const refused = await buy(id)
    expect(refused.status).toBe(409)
    expect(refused.body).toContain('Ingressos esgotados')
    expect(await app.prisma.ticket.count()).toBe(1)

    await answerGateway()

    const res = await app.request('/', { cookie: participant })
    expect(res.body).toContain('Comprar')
    expect(res.body).not.toContain('Ingressos esgotados')
  })

  it('recusa cartão inválido', async () => {
    const id = await createEvent()

    const res = await buy(id, '400000000000001')
    expect(res.status).toBe(422)
    expect(res.body).toContain('O número do cartão precisa ter 16 dígitos')
    expect(res.body).not.toContain('400000000000001')
    expect(await app.prisma.ticket.count()).toBe(0)
  })

  it('recusa evento fora de venda', async () => {
    const draft = await createEvent({ publish: false })

    for (const id of [draft, 'inexistente']) {
      const screen = await app.request(`/eventos/${id}/comprar`, { cookie: participant })
      for (const res of [screen, await buy(id), await buy(id, '1')]) {
        expect(res.status).toBe(404)
        expect(res.body).toContain('Evento indisponível')
      }
    }
    expect(await app.prisma.ticket.count()).toBe(0)
  })

  it('não vende para organizador', async () => {
    const id = await createEvent()
    const screen = await app.request(`/eventos/${id}/comprar`, { cookie: organizer })

    for (const res of [screen, await buy(id, '4000000000000001', organizer)]) {
      expect(res.status).toBe(403)
      expect(res.body).toContain('Acesso não permitido')
    }
    expect(await app.prisma.ticket.count()).toBe(0)
  })
})
