import { evaluateCheckIn, type CheckInSituation } from '../domain/check-in'
import type { createTicketRepository } from '../repositories/ticket-repository'

export type CheckInResult = CheckInSituation | 'empty_code'

type Dependencies = {
  tickets: ReturnType<typeof createTicketRepository>
  now?: () => Date
}

export function createCheckInService({ tickets, now = () => new Date() }: Dependencies) {
  return {
    /** Quem chama já conferiu que o evento é do organizador. */
    async checkIn(eventId: string, typedCode: string): Promise<CheckInResult> {
      const code = typedCode.trim().toUpperCase()
      if (!code) return 'empty_code'

      const assess = async () => evaluateCheckIn(await tickets.findForCheckIn(eventId, code))

      const situation = await assess()
      if (situation !== 'admitted') return situation
      if (await tickets.registerCheckIn(eventId, code, now())) return 'admitted'

      // Outro envio ou um cancelamento chegou antes: vale a situação de agora.
      const current = await assess()
      if (current === 'admitted') throw new Error('Check-in liberado sem registro')
      return current
    },
  }
}

export type CheckInService = ReturnType<typeof createCheckInService>
