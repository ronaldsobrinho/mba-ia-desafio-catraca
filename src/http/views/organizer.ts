import type { Account } from '../../domain/account'
import { html } from './html'
import { layout } from './layout'

export function organizerHomePage(account: Account): string {
  return layout({ title: 'Área de organizador', account, body: html`<h1>Área de organizador</h1>` })
}
