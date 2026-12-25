import type { AddressInfo } from 'node:net'
import { describe, expect, it } from 'vitest'
import type { AuthService } from '../services/auth-service'
import type { CheckInService } from '../services/check-in-service'
import type { DashboardService } from '../services/dashboard-service'
import type { EventService } from '../services/event-service'
import type { MyTicketsService } from '../services/my-tickets-service'
import type { PurchaseService } from '../services/purchase-service'
import type { TicketLookupService } from '../services/ticket-lookup-service'
import { createApp } from './app'

async function getHealth(reachable: boolean) {
  // Sem cookie, `/health` não consulta o serviço de contas.
  const auth = {} as AuthService
  const events = {} as EventService
  const purchases = {} as PurchaseService
  const myTickets = {} as MyTicketsService
  const checkIns = {} as CheckInService
  const dashboard = {} as DashboardService
  const ticketLookup = {} as TicketLookupService
  const app = {
    databaseIsReachable: async () => reachable,
    auth,
    events,
    purchases,
    myTickets,
    checkIns,
    dashboard,
    ticketLookup,
    partnerApiKey: 'chave',
  }
  const server = createApp(app).listen(0)
  try {
    await new Promise((resolve) => server.once('listening', resolve))
    const { port } = server.address() as AddressInfo
    const res = await fetch(`http://localhost:${port}/health`)
    return { status: res.status, body: await res.json() }
  } finally {
    server.close()
  }
}

describe('GET /health', () => {
  it('responde 200 quando o banco responde', async () => {
    expect(await getHealth(true)).toEqual({ status: 200, body: { status: 'ok' } })
  })

  it('responde 503 quando o banco não responde', async () => {
    expect(await getHealth(false)).toEqual({ status: 503, body: { status: 'unavailable' } })
  })
})
