import type { createTicketRepository } from '../repositories/ticket-repository'

type Dependencies = { tickets: ReturnType<typeof createTicketRepository> }

export function createTicketLookupService({ tickets }: Dependencies) {
  return {
    /** Ingresso pelo identificador, de qualquer canal de venda; `null` se não existe. */
    findById(id: string) {
      return tickets.findById(id)
    },
  }
}

export type TicketLookupService = ReturnType<typeof createTicketLookupService>
