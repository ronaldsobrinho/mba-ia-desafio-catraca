# Spec: Motor de compra e pagamento

**Complexity:** high

## 1. Technical Overview

**What:** a tabela de ingressos, a operação de compra com garantia de lotação, o gateway de pagamento simulado e o worker que aplica a resposta dele. Também muda a edição do evento, que passa a recusar lotação menor que as vagas ocupadas.

**Why:** a vitrine e a API vendem pelo mesmo motor. É aqui que a lotação é garantida sob compras simultâneas (R07) e que a compra é respondida sem esperar o gateway (R06).

**Scope:**

**Included:**
- Compra de um ingresso para os dois canais, com preço copiado e código único
- Vagas ocupadas e disponíveis, e consulta dos eventos à venda com as vagas de cada um
- Gateway simulado conforme o final do cartão
- Worker que aplica a resposta só a ingresso pendente, inclusive depois de reiniciar o produto
- Recusa de lotação menor que as vagas ocupadas na edição do evento

**Excluded:**
- Telas de compra e rotas da API de parceiros, que usam esta operação em F04 e F05
- Registro do check-in (F06), painel (F07) e cancelamento (F08)
- Gateway real

**Requirements / Business Rules:**
- A compra confere, nesta ordem: cartão com exatamente 16 dígitos, evento publicado e vaga. Qualquer recusa não grava nada.
- Vagas ocupadas são os ingressos pendentes mais os confirmados. Disponíveis são a lotação menos as ocupadas, ou zero em evento cancelado.
- O ingresso nasce pendente, com o preço vigente do evento.
- O código tem 8 caracteres de `A` a `Z` e `0` a `9` e não se repete.
- A aprovação leva pendente a confirmado; a recusa, pendente a recusado. Em qualquer outro status, a resposta é descartada.
- O número do cartão não é gravado nem registrado em log.

**Error Handling:**

| Situação | Resultado da operação |
|---|---|
| Cartão sem exatamente 16 dígitos | `invalid_card` |
| Evento inexistente, em rascunho ou cancelado | `event_not_available` |
| Sem vaga | `sold_out` |
| Código gerado já existe | Nova tentativa, com outro código |
| Falha ao aplicar uma resposta do gateway | Registro no log; nova tentativa no ciclo seguinte do worker |

Na edição do evento, lotação menor que as vagas ocupadas recebe 422 com `A lotação não pode ser menor que as vagas ocupadas` junto ao campo, e nada é gravado.

## 2. Architecture Impact

Componentes afetados: `prisma/`, `src/domain/`, `src/repositories/`, `src/services/`, `src/jobs/`, `src/http/routes/organizer.ts` e `src/main.ts`.

```mermaid
sequenceDiagram
    participant C as Canal de venda
    participant P as purchase-service
    participant G as Gateway simulado
    participant B as Postgres
    participant W as payment-worker
    C->>P: comprar(evento, comprador, cartão)
    P->>G: autorizar(cartão)
    G-->>P: resultado e instante da resposta
    P->>B: transação: trava o evento, conta as vagas, grava ingresso e pagamento
    P-->>C: ingresso pendente
    loop a cada 200 ms
        W->>B: aplica a próxima resposta vencida, se o ingresso está pendente
    end
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Garantia de lotação (R07) | Uma transação que trava a linha do evento com `SELECT … FOR UPDATE`, conta as vagas ocupadas em um comando seguinte e grava o ingresso | Contador de vagas no evento; isolamento serializável com repetição | Compras do mesmo evento passam uma por vez; em troca, a contagem sai sempre dos ingressos e não há contador para divergir |
| Mudança de lotação | Mesma trava da compra | Conferir antes de gravar | Edição espera compras em andamento; em troca, as duas nunca se cruzam |
| Resposta do gateway | Gravada como pagamento a responder, na mesma transação do ingresso, e aplicada por um worker dentro da aplicação | Temporizador em memória; serviço separado | Consulta periódica ao banco; em troca, reiniciar o produto não perde resposta e nada mais precisa subir |
| Aplicação da resposta | Um pagamento por transação, com `FOR UPDATE SKIP LOCKED` e alteração condicionada ao status pendente | Lote de pagamentos | Mais comandos; em troca, o worker nunca segura dois ingressos e não entra em impasse com o cancelamento |
| Tempo do gateway | Instante sorteado dentro da faixa, com folga para o ciclo do worker: 2,2 a 4 s ou 31 a 37 s | Usar a faixa inteira | Sorteio mais estreito; em troca, a mudança de status fica sempre dentro da tabela |
| Testes sem espera | O worker recebe o instante atual como parâmetro | Variável de ambiente para encurtar o tempo | Nenhuma configuração que possa vazar para o modo padrão |

**Assumptions:**
- A transação de compra espera até 10 segundos por uma conexão, para que uma rajada não falhe por falta de conexão livre.
- O início do evento não impede a compra: a R02 só exige evento publicado e não cancelado.
- O cartão aceita só dígitos, sem espaços nem traços.
- Depois de uma parada, respostas vencidas são aplicadas assim que o produto volta.

## 4. Component Overview

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/domain/ticket.ts` | New | Ingresso | Tipos, status e canal; cálculo de vagas disponíveis; geração do código; formato do cartão |
| `src/domain/simulated-gateway.ts` | New | Gateway simulado | Final do cartão → resultado e instante da resposta |
| `src/services/purchase-service.ts` | New | Compra e vagas | `purchase`, `listOnSale` |
| `src/services/payment-service.ts` | New | Resposta do gateway | `applyDuePayments(now)` |
| `src/repositories/ticket-repository.ts` | New | Acesso aos ingressos | Transação de compra; contagem de vagas ocupadas por evento |
| `src/repositories/payment-repository.ts` | New | Acesso aos pagamentos | Aplicar a próxima resposta vencida |
| `src/repositories/event-repository.ts` | Modified | Acesso aos eventos | Edição com trava e conferência das vagas; eventos publicados |
| `src/services/event-service.ts` | Modified | Casos de uso de evento | Resultado de lotação abaixo das vagas ocupadas |
| `src/jobs/payment-worker.ts` | New | Worker | Ciclo de 200 ms sem sobreposição; continuar depois de erro; parar |
| `src/http/routes/organizer.ts` | Modified | Edição do evento | Mensagem de lotação junto ao campo |
| `src/main.ts` | Modified | Composição | Iniciar o worker com o produto e pará-lo antes de fechar o banco |

**Database:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `prisma/schema.prisma` | Modified | Modelo de dados | `Ticket`, `Payment`, status e canal |
| `prisma/migrations/<timestamp>_tickets/migration.sql` | New | Criação das tabelas | Ver seção 6 |

## 5. API Contracts

Esta feature não cria rota. A operação usada pelos canais é:

```ts
type Buyer =
  | { channel: 'storefront'; accountId: string }
  | { channel: 'partner'; buyerEmail: string }

type PurchaseResult =
  | { outcome: 'accepted'; ticket: { id: string; code: string; status: 'pending' } }
  | { outcome: 'invalid_card' | 'event_not_available' | 'sold_out' }

purchase(input: { eventId: string; buyer: Buyer; cardNumber: string }): Promise<PurchaseResult>
listOnSale(): Promise<(Event & { availableSeats: number })[]>
applyDuePayments(now: Date): Promise<number>
```

`listOnSale` traz só eventos publicados, em ordem de início. `applyDuePayments` devolve quantas respostas tratou.

Os serviços são criados como os da F01 e da F02: `createPurchaseService` e `createPaymentService` recebem os repositórios, e estes recebem o cliente do Prisma.

A rota `POST /organizador/eventos/{id}`, da F02, passa a responder 422 quando a lotação é menor que as vagas ocupadas.

## 6. Data Model

**Table: `tickets`**

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | `text` | No | gerado pelo Prisma (`cuid`) | Primary key |
| `event_id` | `text` | No | - | Evento |
| `channel` | `SalesChannel` | No | - | `storefront` ou `partner` |
| `account_id` | `text` | Yes | - | Participante, na compra pela vitrine |
| `buyer_email` | `text` | Yes | - | E-mail do comprador, na compra pela API |
| `code` | `text` | No | - | Código do ingresso |
| `status` | `TicketStatus` | No | `pending` | `pending`, `confirmed`, `declined`, `cancelled` ou `refunded` |
| `price_cents` | `integer` | No | - | Preço pago |
| `checked_in_at` | `timestamptz` | Yes | - | Instante do check-in |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | Compra |

**Table: `payments`**

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `ticket_id` | `text` | No | - | Primary key; ingresso pago |
| `approved` | `boolean` | No | - | Resultado do gateway simulado |
| `respond_at` | `timestamptz` | No | - | Instante da resposta |
| `applied_at` | `timestamptz` | Yes | - | Quando a resposta foi tratada, aplicada ou descartada |

**Indexes:**

| Index Name | Columns | Type | Purpose |
|------------|---------|------|---------|
| `tickets_code_key` | `code` | btree único | Código único |
| `tickets_event_id_status_idx` | `event_id`, `status` | btree | Contagem de vagas |
| `tickets_account_id_idx` | `account_id` | btree | Ingressos de um participante |
| `payments_applied_at_respond_at_idx` | `applied_at`, `respond_at` | btree | Próxima resposta vencida |

**Constraints:**

| Constraint | Type | Definition | Purpose |
|------------|------|------------|---------|
| `tickets_event_id_fkey` | FOREIGN KEY | `event_id REFERENCES events(id) ON DELETE RESTRICT` | Ingresso sempre tem evento |
| `tickets_account_id_fkey` | FOREIGN KEY | `account_id REFERENCES accounts(id) ON DELETE RESTRICT` | Participante existente |
| `payments_ticket_id_fkey` | FOREIGN KEY | `ticket_id REFERENCES tickets(id) ON DELETE CASCADE` | Pagamento de um ingresso |

**Transação de compra:**
```sql
SELECT status, capacity, price_cents FROM events WHERE id = $1 FOR UPDATE;
SELECT count(*) FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed');
INSERT INTO tickets …;
INSERT INTO payments …;
```

A contagem é um comando separado de propósito: no isolamento padrão do Postgres, cada comando enxerga o que foi confirmado antes de ele começar. Contar no mesmo comando que espera a trava usaria uma visão anterior à compra concorrente.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `src/domain/ticket.test.ts` | Unit | Vagas, código e cartão | Todos os casos |
| `src/domain/simulated-gateway.test.ts` | Unit | Tabela do gateway | Os 5 finais e os limites da faixa |
| `src/jobs/payment-worker.test.ts` | Unit | Ciclo do worker | Continua depois de erro; para |
| `test/integration/purchase.test.ts` | Integration | Compra e vagas com Postgres real | Sucesso, recusas e concorrência |
| `test/integration/payment.test.ts` | Integration | Resposta do gateway | Aprovação, recusa e descarte |
| `test/integration/events.test.ts` | Integration | Edição do evento | Lotação e vagas ocupadas |

**`test/integration/purchase.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `cria um ingresso pendente` | Compra nos dois canais | Um ingresso; código no formato; preço do evento; comprador do canal |
| `recusa sem criar ingresso` | Cartão, rascunho, cancelado, inexistente e esgotado | Resultado certo; nenhum ingresso |
| `ingresso pendente ocupa vaga` | Compra em evento de lotação 2 | `listOnSale` mostra 1 vaga |
| `vende exatamente a lotação em compras simultâneas` | 5 rodadas de 30 compras, lotação 5, evento novo em cada uma | 5 aceitas e 25 `sold_out` em todas |
| `preço novo vale só para a compra seguinte` | Edição entre duas compras | Cada ingresso com o preço da sua compra |

**`test/integration/payment.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `aprovação confirma e recusa libera a vaga` | Resposta vencida | Status e vagas |
| `não aplica antes da hora` | Resposta futura | Continua pendente |
| `descarta resposta de ingresso que não está pendente` | Ingresso cancelado e estornado | Status intacto; resposta tratada uma vez |
| `aplica cada resposta uma vez com dois workers` | Duas execuções simultâneas | Nenhuma resposta repetida |

**`test/integration/events.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `recusa lotação menor que as vagas ocupadas` | 2 vagas ocupadas | 1 é recusado com 422; 2 e 3 são aceitos |
| `redução e compras simultâneas não passam da lotação` | Edição e compras ao mesmo tempo | Vagas ocupadas nunca maiores que a lotação gravada |
