import { describe, expect, it } from 'vitest'
import type { Account } from '../domain/account'
import { createAuthService } from './auth-service'

function setup() {
  const accounts: (Account & { passwordHash: string })[] = []
  const sessions = new Map<string, string>()
  const auth = createAuthService({
    accounts: {
      findByEmail: async (email) => accounts.find((account) => account.email === email) ?? null,
      create: async (data) => {
        if (accounts.some((account) => account.email === data.email)) return null
        const account = { id: String(accounts.length + 1), ...data }
        accounts.push(account)
        return account
      },
    },
    sessions: {
      create: async (tokenHash, accountId) => void sessions.set(tokenHash, accountId),
      findAccount: async (tokenHash) => accounts.find((account) => account.id === sessions.get(tokenHash)) ?? null,
      delete: async (tokenHash) => void sessions.delete(tokenHash),
    },
  })
  return { auth, accounts, sessions }
}

const ana = { name: ' Ana Lima ', email: 'Ana@Example.com', password: 'segredo' }

describe('auth-service', () => {
  it('cadastra sempre como participante', async () => {
    const { auth, accounts, sessions } = setup()

    const result = await auth.register(ana)

    expect(accounts).toMatchObject([{ name: 'Ana Lima', email: 'ana@example.com', role: 'participant' }])
    expect(accounts[0].passwordHash).not.toContain(ana.password)
    expect(sessions.has(result!.token)).toBe(false)
    expect(await auth.accountForToken(result!.token)).toMatchObject({ email: 'ana@example.com' })
  })

  it('não cadastra e-mail repetido', async () => {
    const { auth, sessions } = setup()
    await auth.register(ana)

    expect(await auth.register({ ...ana, email: 'ana@example.com' })).toBeNull()
    expect(sessions.size).toBe(1)
  })

  it('entra com a senha certa', async () => {
    const { auth, sessions } = setup()
    await auth.register(ana)

    const result = await auth.login({ email: 'ANA@example.com', password: 'segredo' })

    expect(result).toMatchObject({ role: 'participant' })
    expect(sessions.size).toBe(2)
    expect(await auth.accountForToken(result!.token)).toMatchObject({ email: 'ana@example.com' })
  })

  it('recusa senha errada e e-mail inexistente', async () => {
    const { auth, sessions } = setup()
    await auth.register(ana)

    expect(await auth.login({ email: ana.email, password: 'errada' })).toBeNull()
    expect(await auth.login({ email: 'ninguem@example.com', password: ana.password })).toBeNull()
    expect(sessions.size).toBe(1)
  })

  it('sair invalida a sessão', async () => {
    const { auth } = setup()
    const { token } = (await auth.register(ana))!

    await auth.logout(token)

    expect(await auth.accountForToken(token)).toBeNull()
  })
})
