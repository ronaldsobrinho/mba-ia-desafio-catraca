import express, { Router, type ErrorRequestHandler, type Request, type Response } from 'express'
import { z } from 'zod'
import { toBrasiliaDateTime } from '../../domain/event'
import { isValidCardNumber } from '../../domain/ticket'
import type { PurchaseService } from '../../services/purchase-service'
import type { TicketLookupService } from '../../services/ticket-lookup-service'
import { requirePartnerKey } from '../middlewares/partner-key'

type PartnerDependencies = {
  apiKey: string
  purchases: PurchaseService
  ticketLookup: TicketLookupService
}

const purchaseBody = z.object({
  buyerEmail: z.email(),
  cardNumber: z.string().refine(isValidCardNumber),
})

/** Status e erro do contrato para cada recusa da compra. */
const REFUSALS = {
  invalid_card: [422, 'invalid_request'],
  event_not_available: [404, 'event_not_available'],
  sold_out: [409, 'sold_out'],
} as const

/** O Postgres não aceita o byte nulo em texto: um identificador assim não existe. */
const canExist = (id: string) => !id.includes('\0')

/** `2026-12-05T21:00:00-03:00`, no horário de Brasília. */
const toStartsAt = (date: Date) => `${toBrasiliaDateTime(date)}:00-03:00`

const handle =
  (handler: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: (error: unknown) => void) => {
    handler(req, res).catch(next)
  }

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  if (error?.status >= 400 && error.status < 500) {
    // Só os erros de leitura do corpo têm `type`; o resto é endereço mal codificado.
    if (error.type) return void res.status(422).json({ error: 'invalid_request' })
    return void res.status(404).json({ error: 'not_found' })
  }
  console.error(error)
  res.status(500).json({ error: 'internal_error' })
}

/** API de parceiros: toda resposta é JSON, inclusive os erros. */
export function partnerRoutes({ apiKey, purchases, ticketLookup }: PartnerDependencies): Router {
  const router = Router()

  // Antes de qualquer outra coisa, inclusive da leitura do corpo.
  router.use(requirePartnerKey(apiKey))

  router.get(
    '/events',
    handle(async (_req, res) => {
      const events = await purchases.listOnSale()
      res.json(
        events.map(({ id, name, startsAt, priceCents, availableSeats }) => ({
          id,
          name,
          startsAt: toStartsAt(startsAt),
          priceCents,
          availableSeats,
        })),
      )
    }),
  )

  router.post(
    '/events/:eventId/purchases',
    // O corpo é lido como JSON qualquer que seja o `Content-Type`.
    express.json({ type: () => true }),
    handle(async (req, res) => {
      const body = purchaseBody.safeParse(req.body)
      if (!body.success) return void res.status(422).json({ error: 'invalid_request' })

      const { buyerEmail, cardNumber } = body.data
      const buyer = { channel: 'partner', buyerEmail } as const
      const { eventId } = req.params
      if (!canExist(eventId)) return void res.status(404).json({ error: 'event_not_available' })

      const result = await purchases.purchase({ eventId, buyer, cardNumber })
      if (result.outcome !== 'accepted') {
        const [status, error] = REFUSALS[result.outcome]
        return void res.status(status).json({ error })
      }
      const { id, code, status } = result.ticket
      res.status(202).json({ ticketId: id, code, status })
    }),
  )

  router.get(
    '/tickets/:ticketId',
    handle(async (req, res) => {
      const { ticketId } = req.params
      const ticket = canExist(ticketId) ? await ticketLookup.findById(ticketId) : null
      if (!ticket) return void res.status(404).json({ error: 'ticket_not_found' })
      const { id, code, eventId, status, checkedInAt } = ticket
      res.json({ ticketId: id, code, eventId, status, checkedIn: checkedInAt !== null })
    }),
  )

  router.use((_req, res) => {
    res.status(404).json({ error: 'not_found' })
  })
  router.use(handleError)

  return router
}
