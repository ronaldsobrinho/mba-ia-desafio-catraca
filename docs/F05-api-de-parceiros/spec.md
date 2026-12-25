# Spec: API de parceiros

**Complexity:** medium

## 1. Technical Overview

**What:** as três rotas da API de parceiros, em `/api/partner`: listar eventos à venda, comprar um ingresso e consultar um ingresso.

**Why:** é o segundo canal de venda. O contrato é fixo, definido no brief, e a compra usa o mesmo motor da vitrine, para que a lotação valha para os dois canais.

**Scope:**

**Included:**
- Autenticação pelo cabeçalho `X-Api-Key`
- Listagem, compra e consulta, com os erros na ordem do contrato
- Chave de parceiro fixa, documentada no README junto com o endereço da API

**Excluded:**
- Cadastro de parceiros, mais de uma chave e limite de requisições
- Vínculo da compra com conta de participante

**Requirements / Business Rules:**
- A chave é conferida antes de qualquer outra coisa, inclusive da leitura do corpo.
- Na compra, os erros são verificados na ordem 401, 422, 404 e 409.
- A consulta vale para ingressos dos dois canais.
- Toda resposta da API é JSON, com os nomes de campo e os textos de erro do contrato.

**Error Handling:**

| Situação | Status | Corpo |
|---|---|---|
| Chave ausente ou inválida, em qualquer rota | 401 | `{"error":"unauthorized"}` |
| Corpo que não é JSON válido, campo faltando, e-mail mal formado ou cartão sem 16 dígitos | 422 | `{"error":"invalid_request"}` |
| Evento inexistente, em rascunho ou cancelado | 404 | `{"error":"event_not_available"}` |
| Sem vaga | 409 | `{"error":"sold_out"}` |
| Ingresso inexistente | 404 | `{"error":"ticket_not_found"}` |
| Endereço que não existe na API | 404 | `{"error":"not_found"}` |
| Falha inesperada | 500 | `{"error":"internal_error"}` |

## 2. Architecture Impact

Componentes afetados: `src/config/env.ts`, `src/http/`, `src/services/`, `src/repositories/ticket-repository.ts`, `src/main.ts` e `README.md`.

```mermaid
graph TD
    A[Parceiro] --> B["src/http/middlewares/partner-key.ts"]
    B --> C["src/http/routes/partner.ts"]
    C --> D["src/services/purchase-service.ts (F03)"]
    C --> E["src/services/ticket-lookup-service.ts"]
    E --> F["src/repositories/ticket-repository.ts"]
    D --> G[Postgres]
    F --> G
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Chave | Valor padrão em `src/config/env.ts`, que `PARTNER_API_KEY` pode trocar | Tabela de parceiros | Uma única chave; em troca, o produto sobe sem configuração e a chave do README sempre vale |
| Comparação da chave | Em tempo constante, sobre o hash das duas | Igualdade de textos | Uma linha a mais; em troca, o tempo de resposta não ajuda a descobrir a chave |
| Montagem | Antes da leitura de formulário e da sessão das páginas | Junto com as páginas | Ordem importa em `app.ts`; em troca, a API não consulta sessão e responde sempre JSON |
| Corpo da compra | Validação com `zod`, com os dois campos como texto | Conversão de tipos | Cartão enviado como número é recusado, porque o contrato define texto |

**Assumptions:**
- `startsAt` sai no horário de Brasília, com fuso explícito, como no exemplo do contrato: `2026-12-05T21:00:00-03:00`.
- A chave é pública, para uso local, e está no README como as senhas da seed.

## 4. Component Overview

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/config/env.ts` | Modified | Configuração | Chave de parceiro com valor padrão |
| `src/http/middlewares/partner-key.ts` | New | Autenticação | Conferir `X-Api-Key` |
| `src/http/routes/partner.ts` | New | Rotas da API | Validar, chamar os serviços, montar respostas e erros em JSON |
| `src/services/ticket-lookup-service.ts` | New | Consulta de ingresso | Buscar por identificador |
| `src/repositories/ticket-repository.ts` | Modified | Acesso aos ingressos | Ingresso por identificador |
| `src/http/app.ts`, `src/main.ts` | Modified | Composição | Montar a API antes das páginas |
| `README.md` | Modified | Documentação | Endereço da API e chave |

## 5. API Contracts

| Method | Path | Success |
|---|---|---|
| GET | `/api/partner/events` | 200, lista de `{id, name, startsAt, priceCents, availableSeats}` |
| POST | `/api/partner/events/{eventId}/purchases` | 202, `{ticketId, code, status}` |
| GET | `/api/partner/tickets/{ticketId}` | 200, `{ticketId, code, eventId, status, checkedIn}` |

**Corpo da compra:**

| Field | Type | Required | Validation |
|-------|------|----------|------------|
| `buyerEmail` | string | Sim | Formato de e-mail |
| `cardNumber` | string | Sim | Exatamente 16 dígitos |

**Request Example:**
```json
{ "buyerEmail": "ana@example.com", "cardNumber": "4000000000000001" }
```

**Response Example (202):**
```json
{ "ticketId": "tkt_51xq", "code": "K7Q2M9XA", "status": "pending" }
```

Cada resposta traz só os campos do contrato. `status` usa os valores `pending`, `confirmed`, `declined`, `cancelled` e `refunded`; `checkedIn` é booleano.

## 6. Data Model

Sem mudança de modelo. Usa as tabelas `events` (F02) e `tickets` (F03).

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `test/integration/partner-api.test.ts` | Integration | As 3 rotas com Postgres real | Sucesso e todos os erros |

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `exige a chave nas três rotas` | Sem chave e com chave errada, também com corpo inválido | 401; corpo exato |
| `lista os eventos à venda` | Rascunho e publicado criados pela gestão | Só o publicado; campos exatos; fuso no início |
| `compra e consulta` | Compra e resposta do gateway | 202 pendente; vagas a menos; consulta com o status novo |
| `confere os erros na ordem do contrato` | Corpo inválido com evento inexistente; evento em rascunho; esgotado | 422, 404 e 409; nenhum ingresso |
| `recusa cada corpo inválido` | JSON quebrado, campo faltando, e-mail e cartão | 422; corpo exato |
| `consulta ingresso da vitrine e ingresso inexistente` | Os dois casos | 200 com os campos; 404 |
| `vende exatamente a lotação em chamadas simultâneas` | 2 rodadas de 30 chamadas, lotação 5 | 5 respostas 202 e 25 respostas 409 |
