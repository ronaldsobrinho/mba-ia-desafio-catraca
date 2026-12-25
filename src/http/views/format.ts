import { toBrasiliaDateTime } from '../../domain/event'

/** `1.234,56`, como o campo de preço mostra. */
export function formatAmount(cents: number): string {
  const reais = String(Math.trunc(cents / 100)).replace(/\B(?=(\d{3})+$)/g, '.')
  return `${reais},${String(cents % 100).padStart(2, '0')}`
}

export function formatPrice(cents: number): string {
  return `R$ ${formatAmount(cents)}`
}

/** `25/01/2027 20:00`, no horário de Brasília. */
export function formatDateTime(date: Date): string {
  const [day, time] = toBrasiliaDateTime(date).split('T')
  return `${day.split('-').reverse().join('/')} ${time}`
}
