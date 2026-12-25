import { Router, type Request, type Response } from 'express'
import type { Event, EventForm } from '../../domain/event'
import type { DashboardService } from '../../services/dashboard-service'
import type { CancelRefusal, EventService } from '../../services/event-service'
import { requireOrganizer } from '../middlewares/session'
import { messagePage } from '../views/message'
import { cancelEventPage, eventPage, newEventPage, organizerHomePage } from '../views/organizer'
import { canExist, formField } from './form-field'

const CANCELLED = 'Evento cancelado não pode ser alterado'
const ONLY_PUBLISHED = 'Só evento publicado pode ser cancelado'
const CAPACITY_BELOW_OCCUPIED = 'A lotação não pode ser menor que as vagas ocupadas'

function readEventForm(req: Request): EventForm {
  return {
    name: formField(req, 'name'),
    startsAt: formField(req, 'startsAt'),
    location: formField(req, 'location'),
    capacity: formField(req, 'capacity'),
    price: formField(req, 'price'),
  }
}

/** Mesma resposta para evento inexistente e evento de outro organizador. */
export function eventNotFound(res: Response): void {
  res.status(404).send(messagePage('Evento não encontrado', res.locals.account))
}

/** Rota da área: exige organizador e repassa as falhas ao tratador de erros. */
export function organizerRoute(handler: (req: Request, res: Response) => Promise<void>) {
  return [
    requireOrganizer,
    (req: Request, res: Response, next: (error: unknown) => void) => {
      if (req.params.id && !canExist(req.params.id)) return eventNotFound(res)
      handler(req, res).catch(next)
    },
  ]
}

/** Toda resposta com a página de gestão leva o painel, calculado na hora do envio. */
export function eventPageSender(dashboard: DashboardService) {
  return async (res: Response, status: number, event: Event, state?: Parameters<typeof eventPage>[3]) => {
    res.status(status).send(eventPage(res.locals.account!, event, await dashboard.summarize(event), state))
  }
}

export function organizerRoutes(events: EventService, dashboard: DashboardService): Router {
  const router = Router()
  const handle = organizerRoute
  const sendEventPage = eventPageSender(dashboard)

  /** Mesma resposta na tela de confirmação e no envio. */
  async function refuseCancel(res: Response, refusal: CancelRefusal): Promise<void> {
    if (refusal.status === 'not_found') return eventNotFound(res)
    const notice = refusal.status === 'draft' ? ONLY_PUBLISHED : CANCELLED
    await sendEventPage(res, 409, refusal.event, { notice })
  }

  router.get(
    '/organizador',
    handle(async (_req, res) => {
      const account = res.locals.account!
      res.send(organizerHomePage(account, await events.list(account.id)))
    }),
  )

  router.get(
    '/organizador/eventos/novo',
    handle(async (_req, res) => {
      res.send(newEventPage(res.locals.account!))
    }),
  )

  router.post(
    '/organizador/eventos',
    handle(async (req, res) => {
      const account = res.locals.account!
      const form = readEventForm(req)
      const result = await events.create(account.id, form)
      if (result.status === 'invalid') {
        return void res.status(422).send(newEventPage(account, { form, errors: result.errors }))
      }
      res.redirect(303, `/organizador/eventos/${result.event.id}`)
    }),
  )

  router.get(
    '/organizador/eventos/:id',
    handle(async (req, res) => {
      const account = res.locals.account!
      const event = await events.find(account.id, req.params.id)
      if (!event) return eventNotFound(res)
      await sendEventPage(res, 200, event)
    }),
  )

  router.post(
    '/organizador/eventos/:id',
    handle(async (req, res) => {
      const account = res.locals.account!
      const form = readEventForm(req)
      const result = await events.update(account.id, req.params.id, form)
      if (result.status === 'not_found') return eventNotFound(res)
      if (result.status === 'cancelled') {
        return sendEventPage(res, 409, result.event, { notice: CANCELLED })
      }
      if (result.status === 'invalid') {
        return sendEventPage(res, 422, result.event, { form, errors: result.errors })
      }
      if (result.status === 'capacity_below_occupied') {
        const errors = { capacity: CAPACITY_BELOW_OCCUPIED }
        return sendEventPage(res, 422, result.event, { form, errors })
      }
      res.redirect(303, `/organizador/eventos/${req.params.id}`)
    }),
  )

  router.post(
    '/organizador/eventos/:id/publicar',
    handle(async (req, res) => {
      const account = res.locals.account!
      const result = await events.publish(account.id, req.params.id)
      if (result.status === 'not_found') return eventNotFound(res)
      if (result.status === 'cancelled') {
        return sendEventPage(res, 409, result.event, { notice: CANCELLED })
      }
      res.redirect(303, `/organizador/eventos/${req.params.id}`)
    }),
  )

  router.get(
    '/organizador/eventos/:id/cancelar',
    handle(async (req, res) => {
      const account = res.locals.account!
      const result = await events.findCancellable(account.id, req.params.id)
      if (result.status !== 'ok') return refuseCancel(res, result)
      res.send(cancelEventPage(account, result.event))
    }),
  )

  router.post(
    '/organizador/eventos/:id/cancelar',
    handle(async (req, res) => {
      const account = res.locals.account!
      const result = await events.cancel(account.id, req.params.id)
      if (result.status !== 'ok') return refuseCancel(res, result)
      res.redirect(303, `/organizador/eventos/${req.params.id}`)
    }),
  )

  return router
}
