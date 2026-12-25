import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startPaymentWorker } from './payment-worker'

beforeEach(() => {
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
})

describe('startPaymentWorker', () => {
  it('continua depois de erro', async () => {
    const failure = new Error('banco fora do ar')
    const applyDuePayments = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(0)
    const onError = vi.fn()
    const worker = startPaymentWorker({ applyDuePayments }, { onError })

    await vi.advanceTimersByTimeAsync(600)

    expect(applyDuePayments).toHaveBeenCalledTimes(3)
    expect(onError).toHaveBeenCalledExactlyOnceWith(failure)
    await worker.stop()
  })

  it('não sobrepõe ciclos e, ao parar, espera o que está em andamento', async () => {
    let finish!: (handled: number) => void
    const applyDuePayments = vi.fn(() => new Promise<number>((resolve) => (finish = resolve)))
    const worker = startPaymentWorker({ applyDuePayments })
    await vi.advanceTimersByTimeAsync(1_000)
    expect(applyDuePayments).toHaveBeenCalledTimes(1)

    let stopped = false
    const stopping = worker.stop().then(() => (stopped = true))
    await vi.advanceTimersByTimeAsync(0)
    expect(stopped).toBe(false)

    finish(0)
    await stopping
    await vi.advanceTimersByTimeAsync(1_000)
    expect(applyDuePayments).toHaveBeenCalledTimes(1)
  })
})
