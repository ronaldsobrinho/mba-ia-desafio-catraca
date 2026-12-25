import { Router, type Request, type Response } from 'express'
import type { MyTicketsService } from '../../services/my-tickets-service'
import type { PurchaseService } from '../../services/purchase-service'
import { requireParticipant } from '../middlewares/session'
import { messagePage } from '../views/message'
import { myTicketsPage } from '../views/my-tickets'
import { purchasePage, storefrontPage } from '../views/storefront'
import { canExist, formField } from './form-field'

const INVALID_CARD = 'O número do cartão precisa ter 16 dígitos'

/** Mesma resposta para evento inexistente e evento fora de venda. */
function eventUnavailable(res: Response): void {
  res.status(404).send(messagePage('Evento indisponível', res.locals.account))
}

export function storefrontRoutes(purchases: PurchaseService, myTickets: MyTicketsService): Router {
  const router = Router()

  /** Repassa as falhas ao tratador de erros. */
  const handle =
    (handler: (req: Request, res: Response) => Promise<void>) =>
    (req: Request, res: Response, next: (error: unknown) => void) => {
      if (req.params.id && !canExist(req.params.id)) return eventUnavailable(res)
      handler(req, res).catch(next)
    }

  const findOnSale = async (id: string) => (await purchases.listOnSale()).find((event) => event.id === id)

  router.get(
    '/',
    handle(async (_req, res) => {
      res.send(storefrontPage(await purchases.listOnSale(), res.locals.account))
    }),
  )

  router.get(
    '/eventos/:id/comprar',
    requireParticipant,
    handle(async (req, res) => {
      const event = await findOnSale(req.params.id)
      if (!event) return eventUnavailable(res)
      res.send(purchasePage(res.locals.account!, event))
    }),
  )

  router.post(
    '/eventos/:id/comprar',
    requireParticipant,
    handle(async (req, res) => {
      const account = res.locals.account!
      const eventId = req.params.id
      // A conta da compra é sempre a da sessão: do formulário só vem o cartão.
      const result = await purchases.purchase({
        eventId,
        buyer: { channel: 'storefront', accountId: account.id },
        cardNumber: formField(req, 'cardNumber'),
      })
      if (result.outcome === 'accepted') return res.redirect(303, '/meus-ingressos')

      const event = await findOnSale(eventId)
      if (!event) return eventUnavailable(res)
      if (result.outcome === 'invalid_card') {
        return void res.status(422).send(purchasePage(account, event, { cardError: INVALID_CARD }))
      }
      if (result.outcome === 'event_not_available') return eventUnavailable(res)
      // A vaga pode ter voltado depois da recusa: a resposta continua sendo a de esgotado.
      res.status(409).send(purchasePage(account, { ...event, availableSeats: 0 }))
    }),
  )

  router.get(
    '/meus-ingressos',
    requireParticipant,
    handle(async (_req, res) => {
      const account = res.locals.account!
      res.send(myTicketsPage(account, await myTickets.list(account.id)))
    }),
  )

  return router
}
