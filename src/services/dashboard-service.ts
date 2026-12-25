import type { Event } from '../domain/event'
import { availableSeats, OCCUPYING_STATUSES, type TicketStatus } from '../domain/ticket'
import type { createTicketRepository } from '../repositories/ticket-repository'

export type Dashboard = {
  confirmed: number
  pending: number
  checkIns: number
  availableSeats: number
  revenueCents: number
  refunded: number
}

type Dependencies = { tickets: ReturnType<typeof createTicketRepository> }

export function createDashboardService({ tickets }: Dependencies) {
  return {
    /** Calculado dos ingressos a cada chamada (R12). Quem chama já conferiu o dono do evento. */
    async summarize(event: Event): Promise<Dashboard> {
      const groups = await tickets.summarizeByStatus(event.id)
      const of = (status: TicketStatus) => groups.find((group) => group.status === status)
      const occupied = groups
        .filter((group) => OCCUPYING_STATUSES.includes(group.status))
        .reduce((total, group) => total + group.tickets, 0)

      return {
        confirmed: of('confirmed')?.tickets ?? 0,
        pending: of('pending')?.tickets ?? 0,
        checkIns: of('confirmed')?.checkedIn ?? 0,
        availableSeats: availableSeats(event, occupied),
        revenueCents: of('confirmed')?.priceCents ?? 0,
        refunded: of('refunded')?.tickets ?? 0,
      }
    },
  }
}

export type DashboardService = ReturnType<typeof createDashboardService>
