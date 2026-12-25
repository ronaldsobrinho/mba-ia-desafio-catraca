import type { TicketStatus } from '../domain/ticket'
import type { createTicketRepository } from '../repositories/ticket-repository'

export type MyTicket = { eventName: string; status: TicketStatus; code: string }

type Dependencies = { tickets: ReturnType<typeof createTicketRepository> }

export function createMyTicketsService({ tickets }: Dependencies) {
  return {
    /** Ingressos do participante; o filtro por conta é feito no banco (R09). */
    async list(accountId: string): Promise<MyTicket[]> {
      const owned = await tickets.listByAccount(accountId)
      return owned.map(({ event, status, code }) => ({ eventName: event.name, status, code }))
    },
  }
}

export type MyTicketsService = ReturnType<typeof createMyTicketsService>
