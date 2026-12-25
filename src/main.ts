import { env } from './config/env'
import { createApp } from './http/app'
import { databaseIsReachable, prisma } from './repositories/prisma'

const server = createApp({ databaseIsReachable }).listen(env.PORT, () => {
  console.log(`Catraca ouvindo na porta ${env.PORT}`)
})

function shutdown(): void {
  server.close(() => {
    void prisma.$disconnect().finally(() => process.exit(0))
  })
}

process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
