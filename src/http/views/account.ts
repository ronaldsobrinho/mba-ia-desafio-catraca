import { field } from './form'
import { html } from './html'
import { layout } from './layout'

export type RegisterErrors = { name?: string; email?: string; password?: string }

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
