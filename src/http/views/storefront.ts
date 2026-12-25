import type { Account } from '../../domain/account'
import type { Event } from '../../domain/event'
import { field } from './form'
import { formatDateTime, formatPrice } from './format'
import { html, type Html } from './html'
import { layout } from './layout'

export type OnSaleEvent = Event & { availableSeats: number }

const SOLD_OUT = 'Ingressos esgotados'

const purchasePath = (event: Event) => `/eventos/${event.id}/comprar`

function details(event: Event): Html {
  return html`<div>${formatDateTime(event.startsAt)} · ${event.location}</div>
    <div>${formatPrice(event.priceCents)}</div>`
}

export function storefrontPage(events: OnSaleEvent[], account?: Account): string {
  // O organizador vê a vitrine sem a opção de comprar.
  const canBuy = account?.role !== 'organizer'
  const rows = events.map(
    (event) => html`<li class="field">
      <h2>${event.name}</h2>
      ${details(event)}
      ${event.availableSeats === 0
        ? html`<strong>${SOLD_OUT}</strong>`
        : canBuy && html`<a href="${purchasePath(event)}">Comprar</a>`}
    </li>`,
  )
  return layout({
    title: 'Eventos',
    account,
    body: html`<h1>Eventos</h1>
      ${rows.length ? html`<ul>${rows}</ul>` : html`<p>Nenhum evento à venda</p>`}`,
  })
}

/**
 * Tela de compra. Sem vaga, o aviso aparece no lugar do formulário, a não ser que
 * haja mensagem no campo do cartão. O número digitado nunca é devolvido.
 */
export function purchasePage(account: Account, event: OnSaleEvent, { cardError }: { cardError?: string } = {}): string {
  const form = html`<form method="post" action="${purchasePath(event)}" novalidate>
    ${field({ name: 'cardNumber', label: 'Número do cartão', type: 'text', inputMode: 'numeric', error: cardError })}
    <button type="submit">Comprar</button>
  </form>`
  return layout({
    title: event.name,
    account,
    body: html`<h1>${event.name}</h1>
      <div class="field">${details(event)}</div>
      ${event.availableSeats === 0 && cardError === undefined ? html`<p><strong>${SOLD_OUT}</strong></p>` : form}`,
  })
}
