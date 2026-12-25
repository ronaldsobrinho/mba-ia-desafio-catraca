import type { Request } from 'express'

/** O Postgres não aceita o byte nulo em texto: um identificador assim não existe. */
export const canExist = (id: string) => !id.includes('\0')

/** Campo ausente, repetido ou com byte nulo conta como vazio. */
export function formField(req: Request, name: string): string {
  const value: unknown = req.body?.[name]
  return typeof value === 'string' && !value.includes('\0') ? value : ''
}
