import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>
let organizer: string
let participant: string
let eventId: string

const NUL = '\0'
const eventForm = {
  name: 'Show de Jazz',
  startsAt: '2099-01-25T20:00',
  location: 'Bar Central',
  capacity: '5',
  price: '100',
}

const clear = async () => {
  await app.prisma.ticket.deleteMany()
  await app.prisma.event.deleteMany()
}

const login = async (email: string) => (await app.request('/entrar', { form: { email, password: SEED_PASSWORD } })).cookie

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
  await clear()
  organizer = await login('organizador.a@example.com')
  participant = await login('participante@example.com')
  const created = await app.request('/organizador/eventos', { form: eventForm, cookie: organizer })
  eventId = created.location!.split('/').at(-1)!
  await app.request(`/organizador/eventos/${eventId}/publicar`, { form: {}, cookie: organizer })
})
afterAll(async () => {
  await clear()
  await app.stop()
})

describe('byte nulo no identificador da URL', () => {
  const organizerRoutes: [string, Record<string, string> | undefined][] = [
    ['', undefined],
    ['', eventForm],
    ['/publicar', {}],
    ['/cancelar', undefined],
    ['/cancelar', {}],
    ['/check-in', undefined],
    ['/check-in', { code: 'ABCD1234' }],
  ]

  it.each(organizerRoutes)('área de organizador responde como inexistente: %s %o', async (suffix, form) => {
    const res = await app.request(`/organizador/eventos/%00${suffix}`, { form, cookie: organizer })
    expect(res.status).toBe(404)
    expect(res.body).toContain('Evento não encontrado')
  })

  it('não muda a resposta de quem não tem acesso', async () => {
    expect(await app.request('/organizador/eventos/%00')).toMatchObject({ status: 303, location: '/entrar' })
    expect((await app.request('/organizador/eventos/%00', { cookie: participant })).status).toBe(403)
  })

  it.each([undefined, { cardNumber: '4000000000000001' }, { cardNumber: '1' }])(
    'compra responde como evento indisponível: %o',
    async (form) => {
      const res = await app.request('/eventos/%00/comprar', { form, cookie: participant })
      expect(res.status).toBe(404)
      expect(res.body).toContain('Evento indisponível')
    },
  )
})

describe('byte nulo em campo de formulário', () => {
  it.each(['name', 'email', 'password'])('cadastro recusa e não cria conta: %s', async (field) => {
    const before = await app.prisma.account.count()
    const form = { name: 'Ana', email: 'nulo@example.com', password: 'segredo' }
    const res = await app.request('/cadastro', { form: { ...form, [field]: `a${NUL}${form[field as keyof typeof form]}` } })
    expect(res.status).toBe(422)
    expect(await app.prisma.account.count()).toBe(before)
  })

  it.each(['email', 'password'])('entrada recusa: %s', async (field) => {
    const form = { email: 'participante@example.com', password: SEED_PASSWORD }
    const res = await app.request('/entrar', { form: { ...form, [field]: `${form[field as keyof typeof form]}${NUL}` } })
    expect(res.status).toBe(401)
    expect(res.setCookie).toBeNull()
  })

  it.each(Object.keys(eventForm))('criação e edição de evento recusam sem gravar: %s', async (field) => {
    const before = await app.prisma.event.findMany()
    const form = { ...eventForm, [field]: `${eventForm[field as keyof typeof eventForm]}${NUL}` }
    for (const path of ['/organizador/eventos', `/organizador/eventos/${eventId}`]) {
      expect((await app.request(path, { form, cookie: organizer })).status).toBe(422)
    }
    expect(await app.prisma.event.findMany()).toEqual(before)
  })

  it('check-in recusa o código', async () => {
    const res = await app.request(`/organizador/eventos/${eventId}/check-in`, {
      form: { code: `ABCD${NUL}1234` },
      cookie: organizer,
    })
    expect(res.status).toBe(422)
  })

  it('compra recusa o cartão sem criar ingresso', async () => {
    const res = await app.request(`/eventos/${eventId}/comprar`, {
      form: { cardNumber: `4000000000000001${NUL}` },
      cookie: participant,
    })
    expect(res.status).toBe(422)
    expect(await app.prisma.ticket.count()).toBe(0)
  })
})

describe('byte nulo no cookie de sessão', () => {
  it('é tratado como visitante', async () => {
    const res = await app.request('/meus-ingressos', { cookie: 'catraca_session=%00' })
    expect(res).toMatchObject({ status: 303, location: '/entrar' })
  })
})
