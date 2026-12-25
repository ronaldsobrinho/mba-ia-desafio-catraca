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

    /** Ingresso com este código neste evento; `null` se não existe ou é de outro evento. */
    async findForCheckIn(eventId: string, code: string) {
      const ticket = await prisma.ticket.findFirst({
        where: { eventId, code },
        select: { status: true, checkedInAt: true, event: { select: { status: true } } },
      })
      return ticket && { status: ticket.status, checkedInAt: ticket.checkedInAt, eventStatus: ticket.event.status }
    },

    /**
     * Grava o instante do check-in só se o ingresso ainda puder entrar; diz se gravou.
     * Num único comando, para que envios simultâneos liberem uma entrada só (R10).
     */
    async registerCheckIn(eventId: string, code: string, at: Date): Promise<boolean> {
      const updated = await prisma.$executeRaw`
        UPDATE tickets SET checked_in_at = ${at}
        FROM events
        WHERE events.id = tickets.event_id AND events.status <> 'cancelled'
          AND tickets.event_id = ${eventId} AND tickets.code = ${code}
          AND tickets.status = 'confirmed' AND tickets.checked_in_at IS NULL`
      return updated === 1
    },

    /**
     * Quantidade, check-ins e soma do preço pago por status, num único comando, para um
     * ingresso não contar em dois números; status sem ingresso não aparece.
     */
    async summarizeByStatus(eventId: string) {
      const groups = await prisma.ticket.groupBy({
        by: ['status'],
        where: { eventId },
        _count: { _all: true, checkedInAt: true },
        _sum: { priceCents: true },
      })
      return groups.map((group) => ({
        status: group.status,
        tickets: group._count._all,
        checkedIn: group._count.checkedInAt,
        priceCents: group._sum.priceCents ?? 0,
      }))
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

    /** Ingresso de qualquer canal de venda. */
    findById(id: string) {
      return prisma.ticket.findUnique({
        where: { id },
        select: { id: true, code: true, eventId: true, status: true, checkedInAt: true },
      })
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
