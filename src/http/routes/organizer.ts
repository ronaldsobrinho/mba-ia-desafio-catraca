import { Router } from 'express'
import { requireOrganizer } from '../middlewares/session'
import { organizerHomePage } from '../views/organizer'

export function organizerRoutes(): Router {
  const router = Router()

  router.get('/organizador', requireOrganizer, (_req, res) => {
    res.send(organizerHomePage(res.locals.account!))
  })

  return router
}
