import { html, type Html } from './html'

type FieldProps = {
  name: string
  label: string
  type: string
  value?: string
  error?: string
  inputMode?: 'numeric' | 'decimal'
  autofocus?: boolean
}

/** Rótulo, valor e mensagem junto ao campo. */
export function field({ name, label, type, value, error, inputMode, autofocus }: FieldProps): Html {
  const errorId = `${name}-error`
  return html`<div class="field">
    <label for="${name}">${label}</label>
    <input id="${name}" name="${name}" type="${type}" value="${value}"${inputMode !== undefined && html` inputmode="${inputMode}"`}${error !== undefined && html` aria-invalid="true" aria-describedby="${errorId}"`}${autofocus && html` autofocus`}>
    ${error !== undefined && html`<p class="error" id="${errorId}">${error}</p>`}
  </div>`
}
