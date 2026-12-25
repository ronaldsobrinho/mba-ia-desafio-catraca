import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { startApp } from './support'

let app: Awaited<ReturnType<typeof startApp>>

beforeAll(async () => {
  app = await startApp()
})
afterAll(() => app.stop())

const newForm = () => ({ name: 'Ana Lima', email: `ana-${randomUUID()}@example.com`, password: 'segredo' })
const register = (form: Record<string, string>) => app.request('/cadastro', { form })
const countAccounts = (email: string) => app.prisma.account.count({ where: { email } })

describe('rotas de conta', () => {
  it('cadastra, sai e entra de novo', async () => {
    const form = newForm()

    const created = await register(form)
    expect(created).toMatchObject({ status: 303, location: '/' })
    expect(created.setCookie).toContain('catraca_session=')
    expect(created.setCookie).toContain('HttpOnly')
    expect(created.setCookie).toContain('SameSite=Lax')
    expect(created.setCookie).not.toMatch(/Expires|Max-Age|Secure/)

    const home = await app.request('/', { cookie: created.cookie })
    expect(home.body).toContain('Ana Lima')
    expect(home.body).toContain('Sair')

    const left = await app.request('/sair', { form: {}, cookie: created.cookie })
    expect(left).toMatchObject({ status: 303, location: '/' })
    expect(left.setCookie).toContain('catraca_session=;')

    const entered = await app.request('/entrar', {
      form: { email: form.email.toUpperCase(), password: form.password },
    })
    expect(entered).toMatchObject({ status: 303, location: '/' })
    expect((await app.request('/', { cookie: entered.cookie })).body).toContain('Ana Lima')
  })

  it.each([
    ['name', '   ', 'Informe o nome'],
    ['email', '', 'Informe um e-mail válido'],
    ['email', 'sem-arroba', 'Informe um e-mail válido'],
    ['password', '', 'Informe a senha'],
  ])('recusa cadastro inválido: %s = "%s"', async (field, value, message) => {
    const form = { ...newForm(), [field]: value }
    const before = await app.prisma.account.count()

    const res = await register(form)

    expect(res).toMatchObject({ status: 422, setCookie: null })
    expect(res.body).toContain(message)
    expect(res.body).not.toContain('segredo')
    expect(await app.prisma.account.count()).toBe(before)
  })

  it('recusa e-mail já cadastrado', async () => {
    const form = newForm()
    await register(form)

    for (const email of [form.email, ` ${form.email.toUpperCase()} `]) {
      const res = await register({ name: 'Outra', email, password: 'outra' })
      expect(res).toMatchObject({ status: 409, setCookie: null })
      expect(res.body).toContain('Este e-mail já está cadastrado')
    }
    expect(await app.prisma.account.findMany({ where: { email: form.email } })).toMatchObject([{ name: 'Ana Lima' }])
  })

  it('aceita só um de dois cadastros simultâneos', async () => {
    const form = newForm()

    const results = await Promise.all([register(form), register(form)])

    expect(results.map((res) => res.status).sort()).toEqual([303, 409])
    expect(await countAccounts(form.email)).toBe(1)
  })

  it('ignora papel enviado no cadastro', async () => {
    const form = newForm()

    const res = await register({ ...form, role: 'organizer' })

    expect(res.status).toBe(303)
    expect((await app.request('/organizador', { cookie: res.cookie })).status).toBe(403)
    expect(await app.prisma.account.findUniqueOrThrow({ where: { email: form.email } })).toMatchObject({
      role: 'participant',
    })
  })

  it('cookie antigo não vale depois de sair', async () => {
    const { cookie } = await register(newForm())

    await app.request('/sair', { form: {}, cookie })

    expect(await app.request('/organizador', { cookie })).toMatchObject({ status: 303, location: '/entrar' })
  })

  it('responde do mesmo jeito a senha errada, e-mail inexistente e campos vazios', async () => {
    const form = newForm()
    await register(form)

    const attempts: Record<string, string>[] = [
      { email: form.email, password: 'errada' },
      { email: 'ninguem@example.com', password: form.password },
      { email: '', password: '' },
      {},
    ]
    for (const attempt of attempts) {
      const res = await app.request('/entrar', { form: attempt })
      expect(res).toMatchObject({ status: 401, setCookie: null })
      expect(res.body).toContain('E-mail ou senha incorretos')
    }
  })
})
