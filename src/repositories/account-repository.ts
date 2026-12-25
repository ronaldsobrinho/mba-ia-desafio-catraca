import { Prisma, type PrismaClient } from '@prisma/client'
import type { Role } from '../domain/account'

const publicFields = { id: true, name: true, email: true, role: true } as const

export function createAccountRepository(prisma: PrismaClient) {
  return {
    findByEmail(email: string) {
      return prisma.account.findUnique({ where: { email }, select: { ...publicFields, passwordHash: true } })
    },

    /** Devolve `null` quando o índice único recusa o e-mail, inclusive em cadastros simultâneos. */
    async create(data: { name: string; email: string; passwordHash: string; role: Role }) {
      try {
        return await prisma.account.create({ data, select: publicFields })
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') return null
        throw error
      }
    },
  }
}
