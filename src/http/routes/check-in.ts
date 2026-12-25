import { Router } from 'express'
import type { CheckInService } from '../../services/check-in-service'
import type { DashboardService } from '../../services/dashboard-service'
import type { EventService } from '../../services/event-service'
import { formField } from './form-field'
import { eventNotFound, eventPageSender, organizerRoute } from './organizer'

export function checkInRoutes(events: EventService, checkIns: CheckInService, dashboard: DashboardService): Router {
  const router = Router()
  const sendEventPage = eventPageSender(dashboard)
  const path = '/organizador/eventos/:id/check-in'

  // Depois do envio, este é o endereço que fica na barra do navegador.
  router.get(
    path,
    organizerRoute(async (req, res) => {
      res.redirect(303, `/organizador/eventos/${req.params.id}`)
    }),
  )

  router.post(
    path,
    organizerRoute(async (req, res) => {
      const account = res.locals.account!
      const event = await events.find(account.id, req.params.id)
      if (!event) return eventNotFound(res)
      const checkIn = await checkIns.checkIn(event.id, formField(req, 'code'))
      // O painel é calculado depois do registro: a entrada liberada já conta em Check-ins.
      await sendEventPage(res, checkIn === 'empty_code' ? 422 : 200, event, { checkIn })
    }),
  )

  return router
}
