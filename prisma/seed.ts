import { PrismaClient, type AccountRole } from '@prisma/client'
import { hash } from 'bcryptjs'

// Credenciais públicas, documentadas no README.
export const SEED_PASSWORD = 'catraca123'

export const SEED_ACCOUNTS: { name: string; email: string; role: AccountRole }[] = [
  { name: 'Organizador A', email: 'organizador.a@example.com', role: 'organizer' },
  { name: 'Organizador B', email: 'organizador.b@example.com', role: 'organizer' },
  { name: 'Participante', email: 'participante@example.com', role: 'participant' },
]

/** Cria ou restaura as contas da seed; pode rodar quantas vezes for preciso. */
export async function seed(prisma: PrismaClient): Promise<void> {
  const passwordHash = await hash(SEED_PASSWORD, 10)
  for (const { name, email, role } of SEED_ACCOUNTS) {
    await prisma.account.upsert({
      where: { email },
      create: { name, email, role, passwordHash },
      update: { name, role, passwordHash },
    })
  }
}

async function main(): Promise<void> {
  const prisma = new PrismaClient()
  try {
    await seed(prisma)
    const emails = SEED_ACCOUNTS.map((account) => account.email)
    const count = (role: AccountRole) => prisma.account.count({ where: { role, email: { in: emails } } })
    console.log(`Seed concluída: ${await count('organizer')} organizadores e ${await count('participant')} participante.`)
  } finally {
    await prisma.$disconnect()
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    console.error(error)
    process.exit(1)
  })
}
