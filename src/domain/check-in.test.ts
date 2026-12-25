import { describe, expect, it } from 'vitest'
import { evaluateCheckIn } from './check-in'
import type { EventStatus } from './event'
import type { TicketStatus } from './ticket'

const USED = new Date('2026-01-01T20:00:00Z')
const ticket = (eventStatus: EventStatus, status: TicketStatus, checkedInAt: Date | null = null) => ({
  eventStatus,
  status,
  checkedInAt,
})

describe('check-in', () => {
  it('avalia as situações em ordem', () => {
    expect(evaluateCheckIn(null)).toBe('invalid_ticket')

    for (const status of ['pending', 'confirmed', 'declined', 'cancelled', 'refunded'] as const) {
      expect(evaluateCheckIn(ticket('cancelled', status))).toBe('event_cancelled')
      expect(evaluateCheckIn(ticket('cancelled', status, USED))).toBe('event_cancelled')
    }
    for (const status of ['pending', 'declined', 'cancelled', 'refunded'] as const) {
      expect(evaluateCheckIn(ticket('published', status))).toBe('not_confirmed')
      expect(evaluateCheckIn(ticket('published', status, USED))).toBe('not_confirmed')
    }
    expect(evaluateCheckIn(ticket('published', 'confirmed', USED))).toBe('already_used')
    expect(evaluateCheckIn(ticket('published', 'confirmed'))).toBe('admitted')
  })
})
