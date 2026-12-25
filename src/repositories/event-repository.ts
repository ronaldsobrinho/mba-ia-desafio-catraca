import type { PrismaClient } from '@prisma/client'
import type { EventData, EventStatus } from '../domain/event'
import { countOccupiedSeats } from './ticket-repository'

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

    /**
     * Edição com a mesma trava da compra, para as duas não se cruzarem. Não grava
     * lotação menor que as vagas ocupadas (R03).
     */
    editByOwner(organizerId: string, id: string, data: EventData) {
      return prisma.$transaction(
        async (tx) => {
          await tx.$queryRaw`SELECT id FROM events WHERE id = ${id} AND organizer_id = ${organizerId} FOR UPDATE`
          const where = { id, organizerId, status: { in: ['draft', 'published'] as EventStatus[] } }
          if (!(await tx.event.findFirst({ where, select: { id: true } }))) return 'unchanged' as const
          if (data.capacity < (await countOccupiedSeats(tx, id))) return 'below_occupied' as const
          await tx.event.update({ where: { id }, data })
          return 'updated' as const
        },
        { maxWait: 10_000 },
      )
    },

    /**
     * Cancela o evento publicado e os ingressos dele numa só transação, com a mesma
     * trava da compra (R11). Devolve se cancelou.
     */
    cancelByOwner(organizerId: string, id: string): Promise<boolean> {
      return prisma.$transaction(
        async (tx) => {
          const [event] = await tx.$queryRaw<{ status: EventStatus }[]>`
            SELECT status FROM events WHERE id = ${id} AND organizer_id = ${organizerId} FOR UPDATE`
          if (event?.status !== 'published') return false

          await tx.event.update({ where: { id }, data: { status: 'cancelled' } })
          // Um comando só: se o worker confirmar um pendente enquanto este espera a linha,
          // o Postgres reavalia o `CASE` e o ingresso sai estornado.
          await tx.$executeRaw`
            UPDATE tickets
            SET status = (CASE status WHEN 'pending' THEN 'cancelled' ELSE 'refunded' END)::"TicketStatus"
            WHERE event_id = ${id} AND status IN ('pending', 'confirmed')`
          return true
        },
        { maxWait: 10_000 },
      )
    },
  }
}
