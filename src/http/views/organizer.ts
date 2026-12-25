import type { Account } from '../../domain/account'
import { toBrasiliaDateTime, type Event, type EventErrors, type EventForm, type EventStatus } from '../../domain/event'
import type { CheckInResult } from '../../services/check-in-service'
import { checkInSection } from './check-in'
import type { Dashboard } from '../../services/dashboard-service'
import { dashboardSection } from './dashboard'
import { field } from './form'
import { formatAmount, formatDateTime, formatPrice } from './format'
import { html, type Html } from './html'
import { layout } from './layout'

const STATUS_LABELS: Record<EventStatus, string> = {
  draft: 'rascunho',
  published: 'publicado',
  cancelled: 'cancelado',
}

const EMPTY_FORM: EventForm = { name: '', startsAt: '', location: '', capacity: '', price: '' }

type FormState = { form?: EventForm; errors?: EventErrors }

const eventPath = (event: Event) => `/organizador/eventos/${event.id}`

// `novalidate`: quem valida e mostra as mensagens é o servidor.
function eventForm(action: string, form: EventForm, errors: EventErrors): Html {
  return html`<form method="post" action="${action}" novalidate>
    ${field({ name: 'name', label: 'Nome', type: 'text', value: form.name, error: errors.name })}
    ${field({ name: 'startsAt', label: 'Data e hora de início', type: 'datetime-local', value: form.startsAt, error: errors.startsAt })}
    ${field({ name: 'location', label: 'Local', type: 'text', value: form.location, error: errors.location })}
    ${field({ name: 'capacity', label: 'Lotação', type: 'text', inputMode: 'numeric', value: form.capacity, error: errors.capacity })}
    ${field({ name: 'price', label: 'Preço (R$)', type: 'text', inputMode: 'decimal', value: form.price, error: errors.price })}
    <button type="submit">Salvar</button>
  </form>`
}

export function organizerHomePage(account: Account, events: Event[]): string {
  const rows = events.map(
    (event) => html`<li>
      <a href="${eventPath(event)}">${event.name}</a>
      <div>${formatDateTime(event.startsAt)} · ${STATUS_LABELS[event.status]}</div>
    </li>`,
  )
  return layout({
    title: 'Área de organizador',
    account,
    body: html`<h1>Área de organizador</h1>
      <p><a href="/organizador/eventos/novo">Novo evento</a></p>
      ${rows.length ? html`<ul>${rows}</ul>` : html`<p>Nenhum evento</p>`}`,
  })
}

export function newEventPage(account: Account, { form = EMPTY_FORM, errors = {} }: FormState = {}): string {
  return layout({
    title: 'Novo evento',
    account,
    body: html`<h1>Novo evento</h1>
      ${eventForm('/organizador/eventos', form, errors)}`,
  })
}

/** Página de gestão. Cada assunto do evento é uma seção; as próximas features acrescentam as suas. */
export function eventPage(
  account: Account,
  event: Event,
  dashboard: Dashboard,
  state: FormState & { notice?: string; checkIn?: CheckInResult } = {},
): string {
  const current: EventForm = {
    name: event.name,
    startsAt: toBrasiliaDateTime(event.startsAt),
    location: event.location,
    capacity: String(event.capacity),
    price: formatAmount(event.priceCents),
  }

  const details =
    event.status === 'cancelled'
      ? html`<dl>
          <dt>Data e hora de início</dt><dd>${formatDateTime(event.startsAt)}</dd>
          <dt>Local</dt><dd>${event.location}</dd>
          <dt>Lotação</dt><dd>${event.capacity}</dd>
        </dl>`
      : eventForm(eventPath(event), state.form ?? current, state.errors ?? {})

  return layout({
    title: event.name,
    account,
    body: html`<h1>${event.name}</h1>
      ${state.notice !== undefined && html`<p class="error" role="alert">${state.notice}</p>`}
      <p>Estado: <strong>${STATUS_LABELS[event.status]}</strong></p>
      <p>Preço: ${formatPrice(event.priceCents)}</p>
      ${event.status === 'draft' &&
      html`<form method="post" action="${eventPath(event)}/publicar" class="field"><button type="submit">Publicar</button></form>`}
      <section>${details}</section>
      ${event.status === 'published' && html`<p><a href="${eventPath(event)}/cancelar">Cancelar evento</a></p>`}
      ${checkInSection(`${eventPath(event)}/check-in`, state.checkIn)}
      ${dashboardSection(dashboard)}`,
  })
}

/** Confirmação antes de cancelar, que não tem volta. Sem JavaScript, como o resto do produto. */
export function cancelEventPage(account: Account, event: Event): string {
  return layout({
    title: 'Cancelar evento',
    account,
    body: html`<h1>Cancelar evento</h1>
      <p><strong>${event.name}</strong></p>
      <p>Esta ação não pode ser desfeita</p>
      <form method="post" action="${eventPath(event)}/cancelar" class="field">
        <button type="submit">Confirmar cancelamento</button>
      </form>
      <p><a href="${eventPath(event)}">Voltar</a></p>`,
  })
}
