import express, { type ErrorRequestHandler, type Express } from 'express'
import type { AuthService } from '../services/auth-service'
import type { CheckInService } from '../services/check-in-service'
import type { DashboardService } from '../services/dashboard-service'
import type { EventService } from '../services/event-service'
import { loadSession } from './middlewares/session'
import { accountRoutes } from './routes/account'
import { checkInRoutes } from './routes/check-in'
import { organizerRoutes } from './routes/organizer'
import { homePage, messagePage } from './views/message'

type AppDependencies = {
  databaseIsReachable: () => Promise<boolean>
  auth: AuthService
  events: EventService
  checkIns: CheckInService
  dashboard: DashboardService
}

const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error)
  // Erros de leitura do formulário já vêm com o status 4xx.
  const status = error?.status >= 400 && error.status < 500 ? error.status : 500
  if (status === 500) console.error(error)
  const message = status === 500 ? 'Algo deu errado' : 'Requisição inválida'
  res.status(status).send(messagePage(message, res.locals.account))
}

export function createApp({ databaseIsReachable, auth, events, checkIns, dashboard }: AppDependencies): Express {
  const app = express()

  app.get('/health', async (_req, res) => {
    const ok = await databaseIsReachable()
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'unavailable' })
  })

  app.use(express.urlencoded({ extended: false }))
  app.use(loadSession(auth))

  app.get('/', (_req, res) => {
    res.send(homePage(res.locals.account))
  })
  app.use(accountRoutes(auth))
  app.use(organizerRoutes(events, dashboard))
  app.use(checkInRoutes(events, checkIns, dashboard))

  app.use((_req, res) => {
    res.status(404).send(messagePage('Página não encontrada', res.locals.account))
  })
  app.use(handleError)

  return app
}
