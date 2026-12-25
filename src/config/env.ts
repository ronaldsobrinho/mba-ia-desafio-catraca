import { z } from 'zod'

const schema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1),
  // Chave pública, para uso local; está no README.
  PARTNER_API_KEY: z.string().min(1).default('catraca-parceiro-local'),
})

export const env = schema.parse(process.env)
