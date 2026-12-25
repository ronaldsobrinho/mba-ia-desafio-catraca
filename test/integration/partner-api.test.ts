import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { toBrasiliaDateTime } from '../../src/domain/event'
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

  it('responde em JSON a um endereço que não existe', async () => {
    expect(await api('/nada')).toEqual({ status: 404, body: { error: 'not_found' } })
  })
})
