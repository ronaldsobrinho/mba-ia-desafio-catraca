import { Prisma, type PrismaClient } from '@prisma/client'
import type { EventStatus } from '../domain/event'
import { OCCUPYING_STATUSES, type Buyer } from '../domain/ticket'

/** Vagas ocupadas de um evento. Dentro de uma transação, chamar depois de travar o evento. */
export function countOccupiedSeats(db: Prisma.TransactionClient, eventId: string): Promise<number> {
  return db.ticket.count({ where: { eventId, status: { in: OCCUPYING_STATUSES } } })
}

type NewPurchase = {
  eventId: string
  buyer: Buyer
  code: string
  payment: { approved: boolean; respondAt: Date }
}

export function createTicketRepository(prisma: PrismaClient) {
  return {
    /**
     * Grava o ingresso e o pagamento a responder, com a linha do evento travada:
     * compras do mesmo evento passam uma por vez (R07).
     */
    async purchase({ eventId, buyer, code, payment }: NewPurchase) {
      try {
        return await prisma.$transaction(
          async (tx) => {
            const [event] = await tx.$queryRaw<{ status: EventStatus; capacity: number; price_cents: number }[]>`
              SELECT status, capacity, price_cents FROM events WHERE id = ${eventId} FOR UPDATE`
            if (event?.status !== 'published') return { outcome: 'event_not_available' as const }

            // Comando separado de propósito: só assim enxerga a compra que liberou a trava.
            if ((await countOccupiedSeats(tx, eventId)) >= event.capacity) return { outcome: 'sold_out' as const }

            const ticket = await tx.ticket.create({
              data: { ...buyer, eventId, code, priceCents: event.price_cents, payment: { create: payment } },
              select: { id: true, code: true },
            })
            return { outcome: 'accepted' as const, ticket: { ...ticket, status: 'pending' as const } }
          },
          // Numa rajada, as compras esperam por uma conexão livre em vez de falhar.
          { maxWait: 10_000 },
        )
      } catch (error) {
        // O único valor único que pode se repetir aqui é o código.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          return { outcome: 'code_taken' as const }
        }
        throw error
      }
    },

    /** Vagas ocupadas por evento; evento sem ingresso não aparece. */
    async countOccupiedByEvent(eventIds: string[]): Promise<Map<string, number>> {
      const groups = await prisma.ticket.groupBy({
        by: ['eventId'],
        where: { eventId: { in: eventIds }, status: { in: OCCUPYING_STATUSES } },
        _count: { _all: true },
      })
      return new Map(groups.map((group) => [group.eventId, group._count._all]))
    },

    /** Ingressos de uma conta, da compra mais recente para a mais antiga, com o nome do evento. */
    listByAccount(accountId: string) {
      return prisma.ticket.findMany({
        where: { accountId },
        orderBy: { createdAt: 'desc' },
        select: { code: true, status: true, event: { select: { name: true } } },
      })
    },
  }
}
