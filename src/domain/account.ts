export type Role = 'participant' | 'organizer'

/** Conta como o restante da aplicação a enxerga, sem o hash da senha. */
export type Account = {
  id: string
  name: string
  email: string
  role: Role
}

export function normalizeName(name: string): string {
  return name.trim()
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}
