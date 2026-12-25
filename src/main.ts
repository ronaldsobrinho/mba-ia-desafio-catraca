import { env } from './config/env'
import { createApp } from './http/app'
import { startPaymentWorker } from './jobs/payment-worker'
import { createAccountRepository } from './repositories/account-repository'
import { createEventRepository } from './repositories/event-repository'
import { createPaymentRepository } from './repositories/payment-repository'
import { databaseIsReachable, prisma } from './repositories/prisma'
import { createSessionRepository } from './repositories/session-repository'
import { createTicketRepository } from './repositories/ticket-repository'
import { createAuthService } from './services/auth-service'
import { createCheckInService } from './services/check-in-service'
import { createDashboardService } from './services/dashboard-service'
import { createEventService } from './services/event-service'
import { createPaymentService } from './services/payment-service'

const auth = createAuthService({
  accounts: createAccountRepository(prisma),
  sessions: createSessionRepository(prisma),
})

const events = createEventService({ events: createEventRepository(prisma) })

const checkIns = createCheckInService({ tickets: createTicketRepository(prisma) })
const dashboard = createDashboardService({ tickets: createTicketRepository(prisma) })

const server = createApp({ databaseIsReachable, auth, events, checkIns, dashboard }).listen(env.PORT, () => {
  console.log(`Catraca ouvindo na porta ${env.PORT}`)
})

const paymentWorker = startPaymentWorker(createPaymentService({ payments: createPaymentRepository(prisma) }))

function shutdown(): void {
  const workerStopped = paymentWorker.stop()
  server.close(() => {
    void workerStopped.then(() => prisma.$disconnect()).finally(() => process.exit(0))
  })
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
