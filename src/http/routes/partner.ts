import { Router, type ErrorRequestHandler, type Request, type Response } from 'express'
import { toBrasiliaDateTime } from '../../domain/event'
import type { PurchaseService } from '../../services/purchase-service'
import { requirePartnerKey } from '../middlewares/partner-key'

type PartnerDependencies = {
  apiKey: string
  purchases: PurchaseService
}

/** `2026-12-05T21:00:00-03:00`, no horário de Brasília. */
const toStartsAt = (date: Date) => `${toBrasiliaDateTime(date)}:00-03:00`

const handle =
  (handler: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: (error: unknown) => void) => {
    handler(req, res).catch(next)
  }

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  console.error(error)
  res.status(500).json({ error: 'internal_error' })
}

/** API de parceiros: toda resposta é JSON, inclusive os erros. */
export function partnerRoutes({ apiKey, purchases }: PartnerDependencies): Router {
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

  router.use((_req, res) => {
    res.status(404).json({ error: 'not_found' })
  })
  router.use(handleError)

  return router
}
