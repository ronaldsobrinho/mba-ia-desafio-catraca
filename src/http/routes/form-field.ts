import type { Request } from 'express'

/** Campo ausente ou repetido no formulário conta como vazio. */
export function formField(req: Request, name: string): string {
  const value: unknown = req.body?.[name]
  return typeof value === 'string' ? value : ''
}
