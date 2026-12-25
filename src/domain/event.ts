export type EventStatus = 'draft' | 'published' | 'cancelled'

/** Campos do formulário, como foram digitados. */
export type EventForm = { name: string; startsAt: string; location: string; capacity: string; price: string }

export type EventData = { name: string; startsAt: Date; location: string; capacity: number; priceCents: number }

export type Event = EventData & { id: string; organizerId: string; status: EventStatus }

export type EventErrors = Partial<Record<keyof EventForm, string>>

export type EventValidation = { ok: true; data: EventData } | { ok: false; errors: EventErrors }

type Parsed<T> = { value: T } | { error: string }

/** Maior valor de uma coluna `integer` do Postgres. */
const MAX_INTEGER = 2_147_483_647
const TOO_LARGE = 'Informe um valor menor'

/** O horário de Brasília é fixo, três horas atrás do UTC. */
const BRASILIA_OFFSET_MS = -3 * 60 * 60 * 1000

/** Data e hora no horário de Brasília, no formato `AAAA-MM-DDTHH:MM` do campo do formulário. */
export function toBrasiliaDateTime(date: Date): string {
  return new Date(date.getTime() + BRASILIA_OFFSET_MS).toISOString().slice(0, 16)
}

/** Lê `AAAA-MM-DDTHH:MM` no horário de Brasília; `null` se a data não existe. */
export function parseStartsAt(text: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return null
  const asUtc = new Date(`${text}:00Z`)
  if (Number.isNaN(asUtc.getTime())) return null
  const date = new Date(asUtc.getTime() - BRASILIA_OFFSET_MS)
  // Dia 30 de fevereiro, por exemplo, seria empurrado para março.
  return toBrasiliaDateTime(date) === text ? date : null
}

/** Aceita `150`, `150,00`, `150.00` e `1.234,56`; um ponto seguido de 3 dígitos separa o milhar. */
export function parsePrice(text: string): Parsed<number> {
  const match = /^(-?)([1-9]\d{0,2}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)$/.exec(text.trim())
  if (!match) return { error: 'Informe o preço em reais, com até 2 casas decimais' }

  const [, sign, amount] = match
  // O separador decimal é o que sobra com 1 ou 2 dígitos no fim.
  const decimals = /[.,](\d{1,2})$/.exec(amount)
  const reais = (decimals ? amount.slice(0, decimals.index) : amount).replaceAll('.', '')
  const cents = Number(reais) * 100 + Number((decimals?.[1] ?? '').padEnd(2, '0'))

  if (sign || cents === 0) return { error: 'O preço precisa ser maior que zero' }
  if (cents > MAX_INTEGER) return { error: TOO_LARGE }
  return { value: cents }
}

function parseCapacity(text: string): Parsed<number> {
  const digits = text.trim()
  const capacity = Number(digits)
  if (!/^\d+$/.test(digits) || capacity < 1) {
    return { error: 'A lotação precisa ser um número inteiro a partir de 1' }
  }
  if (capacity > MAX_INTEGER) return { error: TOO_LARGE }
  return { value: capacity }
}

export function validateEventForm(form: EventForm, now: Date): EventValidation {
  const errors: EventErrors = {}

  const name = form.name.trim()
  if (!name) errors.name = 'Informe o nome'

  const location = form.location.trim()
  if (!location) errors.location = 'Informe o local'

  const startsAt = parseStartsAt(form.startsAt)
  if (!startsAt) errors.startsAt = 'Informe a data e a hora de início'
  else if (startsAt <= now) errors.startsAt = 'A data de início precisa estar no futuro'

  const capacity = parseCapacity(form.capacity)
  if ('error' in capacity) errors.capacity = capacity.error

  const price = parsePrice(form.price)
  if ('error' in price) errors.price = price.error

  if (Object.keys(errors).length || !startsAt || !('value' in capacity) || !('value' in price)) {
    return { ok: false, errors }
  }
  return { ok: true, data: { name, startsAt, location, capacity: capacity.value, priceCents: price.value } }
}
