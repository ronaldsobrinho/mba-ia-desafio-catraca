import { PrismaClient } from '@prisma/client'
import { compare, hash } from 'bcryptjs'
import { afterAll, expect, it } from 'vitest'
import { SEED_ACCOUNTS, SEED_PASSWORD, seed } from '../../prisma/seed'

const prisma = new PrismaClient()
const emails = SEED_ACCOUNTS.map((account) => account.email)

afterAll(() => prisma.$disconnect())

it('roda duas vezes sem duplicar', async () => {
  await seed(prisma)
  await seed(prisma)

  const accounts = await prisma.account.findMany({ where: { email: { in: emails } } })
  expect(accounts.filter((account) => account.role === 'organizer')).toHaveLength(2)
  expect(accounts.filter((account) => account.role === 'participant')).toHaveLength(1)
})

it('restaura a senha da conta', async () => {
  const where = { email: 'organizador.a@example.com' }
  await seed(prisma)
  await prisma.account.update({ where, data: { passwordHash: await hash('outra-senha', 10) } })

  await seed(prisma)

  const account = await prisma.account.findUniqueOrThrow({ where })
  expect(await compare(SEED_PASSWORD, account.passwordHash)).toBe(true)
})
