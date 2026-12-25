import type { EventStatus } from './event'
import type { TicketStatus } from './ticket'

export type CheckInSituation = 'invalid_ticket' | 'event_cancelled' | 'not_confirmed' | 'already_used' | 'admitted'

export type CheckInTicket = { eventStatus: EventStatus; status: TicketStatus; checkedInAt: Date | null }

/** Primeira situação verdadeira, na ordem da R10. `null`: código que não é de um ingresso deste evento. */
export function evaluateCheckIn(ticket: CheckInTicket | null): CheckInSituation {
  if (!ticket) return 'invalid_ticket'
  if (ticket.eventStatus === 'cancelled') return 'event_cancelled'
  if (ticket.status !== 'confirmed') return 'not_confirmed'
  if (ticket.checkedInAt) return 'already_used'
  return 'admitted'
}
