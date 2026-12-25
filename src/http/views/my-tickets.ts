import type { Account } from '../../domain/account'
import type { TicketStatus } from '../../domain/ticket'
import type { MyTicket } from '../../services/my-tickets-service'
import { html } from './html'
import { layout } from './layout'

const STATUS_LABELS: Record<TicketStatus, string> = {
  pending: 'pendente',
  confirmed: 'confirmado',
  declined: 'recusado',
  cancelled: 'cancelado',
  refunded: 'estornado',
}

export function myTicketsPage(account: Account, tickets: MyTicket[]): string {
  const rows = tickets.map(
    (ticket) => html`<li class="field">
      <h2>${ticket.eventName}</h2>
      <div>Status: <strong>${STATUS_LABELS[ticket.status]}</strong></div>
      <div>Código: <code>${ticket.code}</code></div>
    </li>`,
  )
  return layout({
    title: 'Meus ingressos',
    account,
    body: html`<h1>Meus ingressos</h1>
      ${rows.length ? html`<ul>${rows}</ul>` : html`<p>Nenhum ingresso</p>`}`,
  })
}
