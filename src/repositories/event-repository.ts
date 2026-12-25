import type { PrismaClient } from '@prisma/client'
import type { EventData, EventStatus } from '../domain/event'

/** Toda consulta e alteração leva o dono no filtro: evento de outro organizador nunca sai do banco. */
export function createEventRepository(prisma: PrismaClient) {
  return {
    create(organizerId: string, data: EventData) {
      return prisma.event.create({ data: { ...data, organizerId } })
    },

    listByOwner(organizerId: string) {
      return prisma.event.findMany({ where: { organizerId }, orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }] })
    },

    listPublished() {
      return prisma.event.findMany({ where: { status: 'published' }, orderBy: [{ startsAt: 'asc' }, { createdAt: 'asc' }] })
    },

    findByOwner(organizerId: string, id: string) {
      return prisma.event.findFirst({ where: { id, organizerId } })
    },

    /** Altera só se o evento é do dono e está num dos estados `from`; devolve se alterou. */
    async updateByOwner(
      organizerId: string,
      id: string,
      from: EventStatus[],
      data: Partial<EventData> & { status?: EventStatus },
    ) {
      const { count } = await prisma.event.updateMany({ where: { id, organizerId, status: { in: from } }, data })
      return count > 0
    },
  }
}
