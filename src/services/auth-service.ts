import { createHash, randomBytes } from 'node:crypto'
import { compare, hash } from 'bcryptjs'
import { normalizeEmail, normalizeName, type Account, type Role } from '../domain/account'

export type AccountStore = {
  findByEmail(email: string): Promise<(Account & { passwordHash: string }) | null>
  /** Devolve `null` quando o e-mail já está cadastrado. */
  create(data: { name: string; email: string; passwordHash: string; role: Role }): Promise<Account | null>
}

export type SessionStore = {
  create(tokenHash: string, accountId: string): Promise<void>
  findAccount(tokenHash: string): Promise<Account | null>
  delete(tokenHash: string): Promise<void>
}

export type AuthService = ReturnType<typeof createAuthService>

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export function createAuthService({ accounts, sessions }: { accounts: AccountStore; sessions: SessionStore }) {
  /** Cria a sessão e devolve o identificador que vai no cookie; o banco guarda só o hash. */
  async function openSession(accountId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url')
    await sessions.create(hashToken(token), accountId)
    return token
  }

  return {
    /** O cadastro cria sempre participante. Devolve `null` se o e-mail já existe. */
    async register(input: { name: string; email: string; password: string }): Promise<{ token: string } | null> {
      const account = await accounts.create({
        name: normalizeName(input.name),
        email: normalizeEmail(input.email),
        passwordHash: await hash(input.password, 10),
        role: 'participant',
      })
      return account && { token: await openSession(account.id) }
    },

    /** Devolve `null` tanto para e-mail inexistente quanto para senha errada. */
    async login(input: { email: string; password: string }): Promise<{ token: string; role: Role } | null> {
      const account = await accounts.findByEmail(normalizeEmail(input.email))
      if (!account || !(await compare(input.password, account.passwordHash))) return null
      return { token: await openSession(account.id), role: account.role }
    },

    async logout(token: string): Promise<void> {
      await sessions.delete(hashToken(token))
    },

    async accountForToken(token: string): Promise<Account | null> {
      return sessions.findAccount(hashToken(token))
    },
  }
}
