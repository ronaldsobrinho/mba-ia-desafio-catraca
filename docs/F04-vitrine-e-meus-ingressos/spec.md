# Spec: Vitrine e Meus ingressos

**Complexity:** medium

## 1. Technical Overview

**What:** a vitrine pública na página inicial, a tela de compra e a página "Meus ingressos" do participante.

**Why:** é o canal de venda do próprio produto. A compra usa o motor da F03, e o participante acompanha o resultado do pagamento e recebe o código da entrada.

**Scope:**

**Included:**
- Vitrine em `/`, com os eventos à venda, inclusive os esgotados
- Compra de um ingresso com o número do cartão, só para participante logado
- "Meus ingressos", com evento, status e código de cada compra da conta
- Exigência de participante, no mesmo formato da exigência de organizador

**Excluded:**
- Página de detalhe do evento, busca e filtro
- Atualização em tempo real do status: recarregar a página basta
- Cancelamento de ingresso pelo participante

**Requirements / Business Rules:**
- A vitrine mostra nome, data e hora, local e preço dos eventos publicados.
- Sem vaga, `Ingressos esgotados` aparece no lugar da opção de comprar.
- A compra é sempre do participante da sessão; nenhum identificador de conta vem do formulário.
- "Meus ingressos" filtra pela conta da sessão no banco.
- O número do cartão não volta para a tela nem aparece em log.

**Error Handling:**

| Situação | Resposta na tela | Status HTTP |
|---|---|---|
| Visitante na compra ou em "Meus ingressos" | Redireciona para a tela de entrada | 303 |
| Organizador na compra ou em "Meus ingressos" | `Acesso não permitido` | 403 |
| Cartão sem exatamente 16 dígitos | `O número do cartão precisa ter 16 dígitos` | 422 |
| Vaga ocupada antes do envio da compra | `Ingressos esgotados` | 409 |
| Evento inexistente ou fora de venda | `Evento indisponível` | 404 |

## 2. Architecture Impact

Componentes afetados: `src/http/`, `src/services/`, `src/repositories/ticket-repository.ts` e `src/main.ts`.

```mermaid
graph TD
    A[Navegador] --> B["src/http/routes/storefront.ts"]
    B --> C["src/services/purchase-service.ts (F03)"]
    B --> D["src/services/my-tickets-service.ts"]
    D --> E["src/repositories/ticket-repository.ts"]
    E --> F[Postgres]
    C --> F
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Vitrine | Substitui a página inicial `/` | Página própria | A página inicial deixa de ser só o nome do produto; em troca, o visitante chega direto aos eventos |
| Compra | Tela própria por evento, `/eventos/{id}/comprar` | Campo de cartão em cada item da vitrine | Um clique a mais; em troca, a vitrine não exige login e o erro tem onde aparecer |
| Vagas | As mesmas da consulta de eventos à venda da F03 | Cálculo próprio | Nenhum; vitrine e API mostram sempre o mesmo número |
| Depois da compra | Redirecionamento 303 para "Meus ingressos" | Página de confirmação | Recarregar não repete a compra |

**Assumptions:**
- Depois de entrar, o participante volta à vitrine, como já faz a F01, e escolhe o evento de novo.
- O organizador logado vê a vitrine sem a opção de comprar.
- "Meus ingressos" fica em ordem de compra, da mais recente para a mais antiga.

## 4. Component Overview

**Frontend (HTML no servidor):**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/http/views/storefront.ts` | New | Vitrine e compra | Lista de eventos; formulário do cartão; esgotado |
| `src/http/views/my-tickets.ts` | New | Meus ingressos | Evento, status em português e código |
| `src/http/views/layout.ts` | Modified | Navegação | Link `Meus ingressos` para participante |
| `src/http/views/message.ts` | Modified | Página de mensagem | Remover a página inicial antiga |

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/http/routes/storefront.ts` | New | Rotas da vitrine | Vitrine, compra e Meus ingressos |
| `src/http/middlewares/session.ts` | Modified | Acesso | Exigir participante |
| `src/services/my-tickets-service.ts` | New | Ingressos da conta | Listar os ingressos do participante |
| `src/repositories/ticket-repository.ts` | Modified | Acesso aos ingressos | Ingressos de uma conta, com o evento |
| `src/http/app.ts`, `src/main.ts` | Modified | Composição | Ligar serviço e rotas |

## 5. API Contracts

Rotas de página, com formulário (`application/x-www-form-urlencoded`) e resposta em HTML ou redirecionamento.

| Method | Path | Authentication | Success |
|---|---|---|---|
| GET | `/` | Nenhuma | 200, vitrine; `Nenhum evento à venda` quando não há nenhum |
| GET | `/eventos/{id}/comprar` | Participante | 200, formulário, ou `Ingressos esgotados` no lugar dele |
| POST | `/eventos/{id}/comprar` | Participante | 303 para `/meus-ingressos` |
| GET | `/meus-ingressos` | Participante | 200, lista; `Nenhum ingresso` quando não há nenhum |

| Field | Type | Required | Validation | Rótulo |
|-------|------|----------|------------|-------------|
| `cardNumber` | texto | Sim | Exatamente 16 dígitos | `Número do cartão` |

A opção na vitrine e o botão do formulário se chamam `Comprar`. O status aparece como `pendente`, `confirmado`, `recusado`, `cancelado` ou `estornado`.

## 6. Data Model

Sem mudança de modelo. Usa as tabelas `events` (F02) e `tickets` (F03).

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `test/integration/storefront.test.ts` | Integration | Vitrine, compra e Meus ingressos com Postgres real | Sucesso e falhas |

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `mostra só eventos publicados` | Rascunho e publicado criados pela gestão | Só o publicado, com nome, data, local e preço |
| `leva o visitante à entrada` | Tela e envio da compra sem login | 303 para `/entrar`; nenhum ingresso |
| `compra e mostra em Meus ingressos` | Compra e resposta do gateway | Pendente e depois confirmado, com evento e código |
| `mostra esgotado` | Evento sem vaga | No lugar da compra; 409 no envio; volta a vender depois da recusa |
| `recusa cartão inválido` | 15 dígitos | 422; mensagem; número não volta à tela; nenhum ingresso |
| `recusa evento fora de venda` | Rascunho e inexistente | 404; `Evento indisponível` |
| `mostra só os ingressos da conta` | Dois participantes | Cada um vê os seus |
| `não vende para organizador` | Conta de organizador | 403; nenhum ingresso |
