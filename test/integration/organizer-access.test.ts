import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { SEED_PASSWORD, seed } from '../../prisma/seed'
import { startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>

beforeAll(async () => {
  app = await startApp()
  await seed(app.prisma)
})
afterAll(() => app.stop())

const login = (email: string) => app.request('/entrar', { form: { email, password: SEED_PASSWORD } })

describe('área de organizador', () => {
  it.each(['organizador.a@example.com', 'organizador.b@example.com'])('organizador acessa: %s', async (email) => {
    const entered = await login(email)
    expect(entered).toMatchObject({ status: 303, location: '/organizador' })

    const res = await app.request('/organizador', { cookie: entered.cookie })
    expect(res.status).toBe(200)
    expect(res.body).toContain('Área de organizador')
  })

  it('participante não acessa', async () => {
    const entered = await login('participante@example.com')
    expect(entered).toMatchObject({ status: 303, location: '/' })

    const res = await app.request('/organizador', { cookie: entered.cookie })
    expect(res.status).toBe(403)
    expect(res.body).toContain('Acesso não permitido')
    expect(res.body).not.toContain('Área de organizador')
  })

  it('visitante vai para a entrada', async () => {
    expect(await app.request('/organizador')).toMatchObject({ status: 303, location: '/entrar' })
  })
})
