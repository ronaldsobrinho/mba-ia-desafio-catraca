import type { PaymentService } from '../services/payment-service'

type Options = {
  intervalMs?: number
  onError?: (error: unknown) => void
}

const logError = (error: unknown) => console.error('Falha ao aplicar resposta do gateway', error)

/**
 * Aplica as respostas vencidas a cada ciclo. O ciclo seguinte só é agendado quando o
 * atual termina, e uma falha não interrompe o worker.
 */
export function startPaymentWorker(payments: PaymentService, { intervalMs = 200, onError = logError }: Options = {}) {
  let timer: NodeJS.Timeout
  let stopped = false
  let running: Promise<void> = Promise.resolve()

  async function cycle(): Promise<void> {
    try {
      await payments.applyDuePayments(new Date())
    } catch (error) {
      onError(error)
    }
    if (!stopped) schedule()
  }

  function schedule(): void {
    timer = setTimeout(() => {
      running = cycle()
    }, intervalMs)
  }

  schedule()

  return {
    /** Espera o ciclo em andamento, para o banco poder ser fechado em seguida. */
    async stop(): Promise<void> {
      stopped = true
      clearTimeout(timer)
      await running
    },
  }
}
