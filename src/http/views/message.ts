import type { Account } from '../../domain/account'
import { html } from './html'
import { layout } from './layout'

export function messagePage(message: string, account?: Account): string {
  return layout({ title: message, account, body: html`<h1>${message}</h1>` })
}

export function homePage(account?: Account): string {
  return layout({ title: 'Início', account, body: html`<h1>Catraca</h1>` })
}
