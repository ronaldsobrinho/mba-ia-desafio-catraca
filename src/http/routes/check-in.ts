import { Router } from 'express'
import type { CheckInService } from '../../services/check-in-service'
import type { EventService } from '../../services/event-service'
import { eventPage } from '../views/organizer'
import { formField } from './form-field'
import { eventNotFound, organizerRoute } from './organizer'

export function checkInRoutes(events: EventService, checkIns: CheckInService): Router {
  const router = Router()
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
      res.status(checkIn === 'empty_code' ? 422 : 200).send(eventPage(account, event, { checkIn }))
    }),
  )

  return router
}
