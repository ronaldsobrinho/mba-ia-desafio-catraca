export type TicketStatus = 'pending' | 'confirmed' | 'declined' | 'cancelled' | 'refunded'

export type SalesChannel = 'storefront' | 'partner'

export type Buyer = { channel: 'storefront'; accountId: string } | { channel: 'partner'; buyerEmail: string }

/** Status que ocupam vaga. */
export const OCCUPYING_STATUSES: TicketStatus[] = ['pending', 'confirmed']

const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const CODE_LENGTH = 8

export function availableSeats(event: { capacity: number; status: string }, occupied: number): number {
  if (event.status === 'cancelled') return 0
  return Math.max(event.capacity - occupied, 0)
}

/** `randomIndex(n)` devolve um inteiro de 0 a n-1. */
export function generateTicketCode(randomIndex: (size: number) => number): string {
  return Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomIndex(CODE_ALPHABET.length)]).join('')
}

/** Exatamente 16 dígitos, sem espaços nem traços. */
export function isValidCardNumber(cardNumber: string): boolean {
  return /^\d{16}$/.test(cardNumber)
}
