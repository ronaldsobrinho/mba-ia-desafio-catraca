import type { Account } from '../../domain/account'
import { html, type Html } from './html'

const STYLE = html`<style>
  body { margin: 0; font-family: system-ui, sans-serif; line-height: 1.5; color: #1d1d1f; }
  header { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; justify-content: space-between;
    padding: 0.75rem 1.5rem; border-bottom: 1px solid #ddd; }
  nav { display: flex; flex-wrap: wrap; gap: 1rem; align-items: center; }
  nav form { margin: 0; }
  main { max-width: 40rem; margin: 0 auto; padding: 1.5rem; overflow-wrap: anywhere; }
  label { display: block; margin-bottom: 0.25rem; }
  input { font: inherit; padding: 0.4rem 0.5rem; width: 100%; box-sizing: border-box; }
  button { font: inherit; padding: 0.4rem 1rem; cursor: pointer; }
  .field { margin-bottom: 1rem; }
  .error { color: #b00020; margin: 0.25rem 0 0; }
</style>`

function navigation(account: Account | undefined): Html {
  if (!account) {
    return html`<a href="/entrar">Entrar</a> <a href="/cadastro">Criar conta</a>`
  }
  return html`${account.role === 'organizer' && html`<a href="/organizador">Área de organizador</a>`}
    ${account.role === 'participant' && html`<a href="/meus-ingressos">Meus ingressos</a>`}
    <span>${account.name}</span>
    <form method="post" action="/sair"><button type="submit">Sair</button></form>`
}

export function layout({ title, account, body }: { title: string; account?: Account; body: Html }): string {
  return html`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Catraca</title>
  ${STYLE}
</head>
<body>
  <header>
    <a href="/">Catraca</a>
    <nav>${navigation(account)}</nav>
  </header>
  <main>${body}</main>
</body>
</html>`.value
}
