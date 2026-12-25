import express, { type Express } from 'express'

type AppDependencies = {
  databaseIsReachable: () => Promise<boolean>
}

export function createApp({ databaseIsReachable }: AppDependencies): Express {
  const app = express()

  app.get('/health', async (_req, res) => {
    const ok = await databaseIsReachable()
    res.status(ok ? 200 : 503).json({ status: ok ? 'ok' : 'unavailable' })
  })

  return app
}
