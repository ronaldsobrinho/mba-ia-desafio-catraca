import type { Dashboard } from '../../services/dashboard-service'
import { formatPrice } from './format'
import { html, type Html } from './html'

export function dashboardSection(dashboard: Dashboard): Html {
  const numbers: [string, string | number][] = [
    ['Confirmados', dashboard.confirmed],
    ['Pendentes', dashboard.pending],
    ['Check-ins', dashboard.checkIns],
    ['Vagas disponíveis', dashboard.availableSeats],
    ['Receita', formatPrice(dashboard.revenueCents)],
    ['Estornados', dashboard.refunded],
  ]
  return html`<section>
    <h2>Painel</h2>
    <dl>${numbers.map(([label, value]) => html`<dt>${label}</dt><dd>${value}</dd>`)}</dl>
  </section>`
}
