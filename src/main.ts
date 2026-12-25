import { env } from './config/env'
import { createApp } from './http/app'
import { createAccountRepository } from './repositories/account-repository'
import { databaseIsReachable, prisma } from './repositories/prisma'
import { createSessionRepository } from './repositories/session-repository'
import { createAuthService } from './services/auth-service'

const auth = createAuthService({
  accounts: createAccountRepository(prisma),
  sessions: createSessionRepository(prisma),
})

const server = createApp({ databaseIsReachable, auth }).listen(env.PORT, () => {
  console.log(`Catraca ouvindo na porta ${env.PORT}`)
})

function shutdown(): void {
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0))
  })
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
