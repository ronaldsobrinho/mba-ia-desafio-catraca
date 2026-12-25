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
import { createEventService } from './services/event-service'
import { createPaymentService } from './services/payment-service'
import { createPurchaseService } from './services/purchase-service'
import { createTicketLookupService } from './services/ticket-lookup-service'

const auth = createAuthService({
  accounts: createAccountRepository(prisma),
  sessions: createSessionRepository(prisma),
})

const eventRepository = createEventRepository(prisma)
const events = createEventService({ events: eventRepository })
const ticketRepository = createTicketRepository(prisma)
const purchases = createPurchaseService({ events: eventRepository, tickets: ticketRepository })
const ticketLookup = createTicketLookupService({ tickets: ticketRepository })

const app = createApp({
  databaseIsReachable,
  auth,
  events,
  purchases,
  ticketLookup,
  partnerApiKey: env.PARTNER_API_KEY,
})
const server = app.listen(env.PORT, () => {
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
