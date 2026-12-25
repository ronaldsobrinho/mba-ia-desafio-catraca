import type { createPaymentRepository } from '../repositories/payment-repository'

type Dependencies = { payments: ReturnType<typeof createPaymentRepository> }

export function createPaymentService({ payments }: Dependencies) {
  return {
    /** Aplica as respostas do gateway vencidas até `now`; devolve quantas tratou. */
    async applyDuePayments(now: Date): Promise<number> {
      let handled = 0
      while (await payments.applyNextDue(now)) handled++
      return handled
    },
  }
}

export type PaymentService = ReturnType<typeof createPaymentService>
