import type { PrismaClient } from '@prisma/client'

export function createSessionRepository(prisma: PrismaClient) {
  return {
    async create(tokenHash: string, accountId: string): Promise<void> {
      await prisma.session.create({ data: { tokenHash, accountId } })
    },

    async findAccount(tokenHash: string) {
      const session = await prisma.session.findUnique({
        where: { tokenHash },
        select: { account: { select: { id: true, name: true, email: true, role: true } } },
      })
      return session?.account ?? null
    },

    /** Não falha se a sessão já não existe. */
    async delete(tokenHash: string): Promise<void> {
      await prisma.session.deleteMany({ where: { tokenHash } })
    },
  }
}
