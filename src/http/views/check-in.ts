import type { CheckInResult } from '../../services/check-in-service'
import { field } from './form'
import { html, type Html } from './html'

const MESSAGES: Record<Exclude<CheckInResult, 'empty_code'>, string> = {
  invalid_ticket: 'Ingresso inválido para este evento',
  event_cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  already_used: 'Ingresso já utilizado',
  admitted: 'Entrada liberada',
}

/** Seção da página de gestão. `result` é a resposta ao envio; o campo volta sempre vazio. */
export function checkInSection(action: string, result?: CheckInResult): Html {
  return html`<section>
    <h2>Check-in</h2>
    ${result !== undefined && result !== 'empty_code' && html`<p role="status"><strong>${MESSAGES[result]}</strong></p>`}
    <form method="post" action="${action}" novalidate>
      ${field({
        name: 'code',
        label: 'Código do ingresso',
        type: 'text',
        autofocus: result !== undefined,
        error: result === 'empty_code' ? 'Informe o código do ingresso' : undefined,
      })}
      <button type="submit">Fazer check-in</button>
    </form>
  </section>`
}
