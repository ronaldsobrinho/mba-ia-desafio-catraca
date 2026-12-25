import type { PrismaClient } from '@prisma/client'

export function createPaymentRepository(prisma: PrismaClient) {
  return {
    /**
     * Trata a resposta vencida mais antiga; devolve `false` se não há nenhuma.
     * Uma por transação: nunca segura dois ingressos ao mesmo tempo.
     */
    applyNextDue(now: Date): Promise<boolean> {
      return prisma.$transaction(async (tx) => {
        // `SKIP LOCKED`: outro worker segue para a próxima em vez de esperar por esta.
        const [payment] = await tx.$queryRaw<{ ticket_id: string; approved: boolean }[]>`
          SELECT ticket_id, approved FROM payments
          WHERE applied_at IS NULL AND respond_at <= ${now}
          ORDER BY respond_at
          LIMIT 1
          FOR UPDATE SKIP LOCKED`
        if (!payment) return false

        // Só o ingresso pendente muda; nos outros status a resposta é descartada.
        await tx.ticket.updateMany({
          where: { id: payment.ticket_id, status: 'pending' },
          data: { status: payment.approved ? 'confirmed' : 'declined' },
        })
        await tx.payment.update({ where: { ticketId: payment.ticket_id }, data: { appliedAt: now } })
        return true
      })
    },
  }
}
