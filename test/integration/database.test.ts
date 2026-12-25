import { afterAll, expect, it } from 'vitest'
import { databaseIsReachable, prisma } from '../../src/repositories/prisma'

afterAll(() => prisma.$disconnect())

it('alcança o Postgres dos gates', async () => {
  expect(await databaseIsReachable()).toBe(true)
})
