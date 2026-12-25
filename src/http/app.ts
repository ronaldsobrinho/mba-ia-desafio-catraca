import express, { type ErrorRequestHandler, type Express } from 'express'
import type { AuthService } from '../services/auth-service'
import type { CheckInService } from '../services/check-in-service'
import type { DashboardService } from '../services/dashboard-service'
import type { EventService } from '../services/event-service'
import type { MyTicketsService } from '../services/my-tickets-service'
import type { PurchaseService } from '../services/purchase-service'
import type { TicketLookupService } from '../services/ticket-lookup-service'
import { loadSession } from './middlewares/session'
import { accountRoutes } from './routes/account'
import { checkInRoutes } from './routes/check-in'
import { organizerRoutes } from './routes/organizer'
import { partnerRoutes } from './routes/partner'
import { storefrontRoutes } from './routes/storefront'
import { messagePage } from './views/message'

type AppDependencies = {
  databaseIsReachable: () => Promise<boolean>
  auth: AuthService
  events: EventService
  purchases: PurchaseService
  myTickets: MyTicketsService
  checkIns: CheckInService
  dashboard: DashboardService
  ticketLookup: TicketLookupService
  partnerApiKey: string
}

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  // Erros de leitura do formulário já vêm com o status 4xx.
  const status = error?.status >= 400 && error.status < 500 ? error.status : 500
  if (status === 500) console.error(error)
  const message = status === 500 ? 'Algo deu errado' : 'Requisição inválida'
  res.status(status).send(messagePage(message, res.locals.account))
}

export function createApp(dependencies: AppDependencies): Express {
  const { databaseIsReachable, auth, events, purchases, myTickets, checkIns, dashboard } = dependencies
  const { ticketLookup, partnerApiKey } = dependencies
  const app = express()

  app.get('/health', async (_req, res) => {
    const ok = await databaseIsReachable()
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'unavailable' })
  })

  // Antes do formulário e da sessão: a API não usa nenhum dos dois.
  app.use('/api/partner', partnerRoutes({ apiKey: partnerApiKey, purchases, ticketLookup }))

  app.use(express.urlencoded({ extended: false }))
  app.use(loadSession(auth))

  app.use(storefrontRoutes(purchases, myTickets))
  app.use(accountRoutes(auth))
  app.use(organizerRoutes(events, dashboard))
  app.use(checkInRoutes(events, checkIns, dashboard))

  app.use((_req, res) => {
    res.status(404).send(messagePage('Página não encontrada', res.locals.account))
  })
  app.use(handleError)

  return app
}
