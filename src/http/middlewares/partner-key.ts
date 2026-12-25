import { createHash, timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'

const hash = (value: string) => createHash('sha256').update(value).digest()

/** Exige o cabeçalho `X-Api-Key`. A comparação leva o mesmo tempo para qualquer chave. */
export function requirePartnerKey(apiKey: string): RequestHandler {
  const expected = hash(apiKey)
  return (req, res, next) => {
    if (timingSafeEqual(hash(req.get('x-api-key') ?? ''), expected)) return next()
    res.status(401).json({ error: 'unauthorized' })
  }
}
