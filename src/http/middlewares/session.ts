import type { CookieOptions, Request, RequestHandler, Response } from 'express'
import type { Account, Role } from '../../domain/account'
import type { AuthService } from '../../services/auth-service'
import { messagePage } from '../views/message'

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Locals {
      account?: Account
    }
  }
}

const COOKIE_NAME = 'catraca_session'
// Sem data de expiração e sem `Secure`: o produto roda só em HTTP local.
const COOKIE_OPTIONS: CookieOptions = { httpOnly: true, sameSite: 'lax', path: '/' }

export function readSessionToken(req: Request): string | undefined {
  for (const pair of req.headers.cookie?.split(';') ?? []) {
    const [name, value] = pair.trim().split('=')
    if (name === COOKIE_NAME && value) return value
  }
  return undefined
}

export function setSessionCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, COOKIE_OPTIONS)
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS)
}

export function homePathFor(role: Role): string {
  return role === 'organizer' ? '/organizador' : '/'
}

/** Expõe em `res.locals.account` a conta da sessão, se houver. */
export function loadSession(auth: AuthService): RequestHandler {
  return async (req, res, next) => {
    try {
      const token = readSessionToken(req)
      if (token) res.locals.account = (await auth.accountForToken(token)) ?? undefined
      next()
    } catch (error) {
      next(error)
    }
  }
}

export const requireLogin: RequestHandler = (_req, res, next) => {
  if (!res.locals.account) return res.redirect(303, '/entrar')
  next()
}

/** Visitante vai para a entrada; conta de outro papel recebe 403. */
function requireRole(role: Role): RequestHandler {
  return (req, res, next) => {
    requireLogin(req, res, () => {
      const account = res.locals.account
      if (account?.role !== role) {
        return void res.status(403).send(messagePage('Acesso não permitido', account))
      }
      next()
    })
  }
}

export const requireOrganizer = requireRole('organizer')

export const requireParticipant = requireRole('participant')
