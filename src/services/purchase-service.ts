import { randomInt } from 'node:crypto'
import type { Event } from '../domain/event'
import { authorize } from '../domain/simulated-gateway'
import { availableSeats, generateTicketCode, isValidCardNumber, type Buyer } from '../domain/ticket'
import type { createEventRepository } from '../repositories/event-repository'
import type { createTicketRepository } from '../repositories/ticket-repository'

export type PurchaseResult =
  | { outcome: 'accepted'; ticket: { id: string; code: string; status: 'pending' } }
  | { outcome: 'invalid_card' | 'event_not_available' | 'sold_out' }

type Dependencies = {
  events: ReturnType<typeof createEventRepository>
  tickets: ReturnType<typeof createTicketRepository>
  now?: () => Date
  newCode?: () => string
}

const CODE_ATTEMPTS = 5

export function createPurchaseService({
  events,
  tickets,
  now = () => new Date(),
  newCode = () => generateTicketCode(randomInt),
}: Dependencies) {
  return {
    /** Compra um ingresso, para os dois canais. Responde sem esperar o gateway (R06). */
    async purchase(input: { eventId: string; buyer: Buyer; cardNumber: string }): Promise<PurchaseResult> {
      const { eventId, buyer, cardNumber } = input
      if (!isValidCardNumber(cardNumber)) return { outcome: 'invalid_card' }

      // O número do cartão não passa daqui: só o resultado do gateway é gravado.
      const payment = authorize(cardNumber, now())

      for (let attempt = 0; attempt < CODE_ATTEMPTS; attempt++) {
        const result = await tickets.purchase({ eventId, buyer, code: newCode(), payment })
        if (result.outcome !== 'code_taken') return result
      }
      throw new Error('Não foi possível gerar um código de ingresso livre')
    },

    /** Eventos publicados, em ordem de início, com as vagas disponíveis de cada um. */
    async listOnSale(): Promise<(Event & { availableSeats: number })[]> {
      const published = await events.listPublished()
      const occupied = await tickets.countOccupiedByEvent(published.map((event) => event.id))
      return published.map((event) => ({ ...event, availableSeats: availableSeats(event, occupied.get(event.id) ?? 0) }))
    },
  }
}

export type PurchaseService = ReturnType<typeof createPurchaseService>
