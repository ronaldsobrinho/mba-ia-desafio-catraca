import { PrismaClient } from '@prisma/client'
import type { AddressInfo } from 'node:net'
import { createApp } from '../../src/http/app'
import { createAccountRepository } from '../../src/repositories/account-repository'
import { createEventRepository } from '../../src/repositories/event-repository'
import { createSessionRepository } from '../../src/repositories/session-repository'
import { createTicketRepository } from '../../src/repositories/ticket-repository'
import { createAuthService } from '../../src/services/auth-service'
import { createCheckInService } from '../../src/services/check-in-service'
import { createDashboardService } from '../../src/services/dashboard-service'
import { createEventService } from '../../src/services/event-service'
import { createMyTicketsService } from '../../src/services/my-tickets-service'
import { createPurchaseService } from '../../src/services/purchase-service'
import { createTicketLookupService } from '../../src/services/ticket-lookup-service'

export const PARTNER_API_KEY = 'chave-dos-testes'

/** Sobe a aplicação com as mesmas peças de `src/main.ts`, numa porta livre. */
export async function startApp() {
  const prisma = new PrismaClient()
  const auth = createAuthService({
    accounts: createAccountRepository(prisma),
    sessions: createSessionRepository(prisma),
  })
  const eventRepository = createEventRepository(prisma)
  const events = createEventService({ events: eventRepository })
  const tickets = createTicketRepository(prisma)
  const purchases = createPurchaseService({ events: eventRepository, tickets })
  const myTickets = createMyTicketsService({ tickets })
  const checkIns = createCheckInService({ tickets })
  const dashboard = createDashboardService({ tickets })
  const ticketLookup = createTicketLookupService({ tickets })
  const app = {
    databaseIsReachable: async () => true,
    auth,
    events,
    purchases,
    myTickets,
    checkIns,
    dashboard,
    ticketLookup,
    partnerApiKey: PARTNER_API_KEY,
  }
  const server = createApp(app).listen(0)
  await new Promise((resolve) => server.once('listening', resolve))
  const url = `http://localhost:${(server.address() as AddressInfo).port}`

  /** Não segue redirecionamentos. Com `form`, envia `POST`. */
  async function request(path: string, { form, cookie }: { form?: Record<string, string>; cookie?: string } = {}) {
    const res = await fetch(url + path, {
      method: form ? 'POST' : 'GET',
      body: form && new URLSearchParams(form),
      headers: cookie ? { cookie } : {},
      redirect: 'manual',
    })
    const setCookie = res.headers.get('set-cookie')
    return {
      status: res.status,
      location: res.headers.get('location'),
      setCookie,
      cookie: setCookie?.split(';')[0] ?? '',
      body: await res.text(),
    }
  }

  async function stop() {
    server.close()
    await prisma.$disconnect()
  }

  return { url, prisma, purchases, request, stop }
}
