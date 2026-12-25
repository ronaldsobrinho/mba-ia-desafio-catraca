import { html, type Html } from './html'
import { layout } from './layout'

export type RegisterErrors = { name?: string; email?: string; password?: string }

function field(props: { name: string; label: string; type: string; value?: string; error?: string }): Html {
  const { name, label, type, value, error } = props
  const errorId = `${name}-error`
  return html`<div class="field">
    <label for="${name}">${label}</label>
    <input id="${name}" name="${name}" type="${type}" value="${value}"${error !== undefined && html` aria-invalid="true" aria-describedby="${errorId}"`}>
    ${error !== undefined && html`<p class="error" id="${errorId}">${error}</p>`}
  </div>`
}

// `novalidate` nos formulários: quem valida e mostra as mensagens é o servidor.

export function registerPage(state: { name?: string; email?: string; errors?: RegisterErrors } = {}): string {
  const errors = state.errors ?? {}
  return layout({
    title: 'Criar conta',
    body: html`<h1>Criar conta</h1>
      <form method="post" action="/cadastro" novalidate>
        ${field({ name: 'name', label: 'Nome', type: 'text', value: state.name, error: errors.name })}
        ${field({ name: 'email', label: 'E-mail', type: 'email', value: state.email, error: errors.email })}
        ${field({ name: 'password', label: 'Senha', type: 'password', error: errors.password })}
        <button type="submit">Criar conta</button>
      </form>`,
  })
}

export function loginPage(state: { email?: string; error?: string } = {}): string {
  return layout({
    title: 'Entrar',
    body: html`<h1>Entrar</h1>
      ${state.error !== undefined && html`<p class="error" role="alert">${state.error}</p>`}
      <form method="post" action="/entrar" novalidate>
        ${field({ name: 'email', label: 'E-mail', type: 'email', value: state.email })}
        ${field({ name: 'password', label: 'Senha', type: 'password' })}
        <button type="submit">Entrar</button>
      </form>`,
  })
}
