export type GatewayResponse = { approved: boolean; respondAt: Date }

type Range = { minMs: number; maxMs: number }

// Mais estreitas que as da tabela (2 a 5 s e 30 a 40 s), para caber o ciclo do worker.
const FAST: Range = { minMs: 2_200, maxMs: 4_000 }
const SLOW: Range = { minMs: 31_000, maxMs: 37_000 }

const BY_ENDING: Record<string, { approved: boolean; delay: Range }> = {
  '0001': { approved: true, delay: FAST },
  '0002': { approved: false, delay: FAST },
  '0003': { approved: true, delay: SLOW },
  '0004': { approved: false, delay: SLOW },
}

const OTHER = { approved: false, delay: FAST }

/** `random()` devolve um número de 0 (inclusive) a 1 (exclusive). */
export function authorize(cardNumber: string, now: Date, random: () => number = Math.random): GatewayResponse {
  const { approved, delay } = BY_ENDING[cardNumber.slice(-4)] ?? OTHER
  const delayMs = delay.minMs + Math.round(random() * (delay.maxMs - delay.minMs))
  return { approved, respondAt: new Date(now.getTime() + delayMs) }
}
