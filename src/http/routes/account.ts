import { Router, type Request } from 'express'
import { z } from 'zod'
import { normalizeEmail, normalizeName } from '../../domain/account'
import type { AuthService } from '../../services/auth-service'
import { clearSessionCookie, homePathFor, readSessionToken, setSessionCookie } from '../middlewares/session'
import { loginPage, registerPage, type RegisterErrors } from '../views/account'

/** Campo ausente ou repetido no formulário conta como vazio. */
function formField(req: Request, name: string): string {
  const value: unknown = req.body?.[name]
  return typeof value === 'string' ? value : ''
}

const emailFormat = z.email()

function validateRegistration(input: { name: string; email: string; password: string }): RegisterErrors {
  const errors: RegisterErrors = {}
  if (!normalizeName(input.name)) errors.name = 'Informe o nome'
  if (!emailFormat.safeParse(normalizeEmail(input.email)).success) errors.email = 'Informe um e-mail válido'
  if (!input.password) errors.password = 'Informe a senha'
  return errors
}

export function accountRoutes(auth: AuthService): Router {
  const router = Router()

  router.get('/cadastro', (_req, res) => {
    const account = res.locals.account
    if (account) return res.redirect(303, homePathFor(account.role))
    res.send(registerPage())
  })

  router.post('/cadastro', async (req, res, next) => {
    try {
      // Só estes campos são lidos: um `role` enviado no formulário é ignorado.
      const input = {
        name: formField(req, 'name'),
        email: formField(req, 'email'),
        password: formField(req, 'password'),
      }
      const errors = validateRegistration(input)
      if (Object.keys(errors).length) {
        return void res.status(422).send(registerPage({ ...input, errors }))
      }

      const session = await auth.register(input)
      if (!session) {
        const errors = { email: 'Este e-mail já está cadastrado' }
        return void res.status(409).send(registerPage({ ...input, errors }))
      }
      setSessionCookie(res, session.token)
      res.redirect(303, '/')
    } catch (error) {
      next(error)
    }
  })

  router.get('/entrar', (_req, res) => {
    const account = res.locals.account
    if (account) return res.redirect(303, homePathFor(account.role))
    res.send(loginPage())
  })

  router.post('/entrar', async (req, res, next) => {
    try {
      const email = formField(req, 'email')
      const session = await auth.login({ email, password: formField(req, 'password') })
      if (!session) {
        return void res.status(401).send(loginPage({ email, error: 'E-mail ou senha incorretos' }))
      }
      setSessionCookie(res, session.token)
      res.redirect(303, homePathFor(session.role))
    } catch (error) {
      next(error)
    }
  })

  router.post('/sair', async (req, res, next) => {
    try {
      const token = readSessionToken(req)
      if (token) await auth.logout(token)
      clearSessionCookie(res)
      res.redirect(303, '/')
    } catch (error) {
      next(error)
    }
  })

  return router
}
