# Spec: Cancelamento de evento

**Complexity:** medium

## 1. Technical Overview

**What:** a ação de cancelar um evento publicado, com aviso e confirmação, e a mudança dos ingressos dele na mesma transação.

**Why:** é a regra que atravessa todas as features: vitrine, API, compra, gateway, check-in e painel precisam refletir o cancelamento. Elas já tratam o estado cancelado; falta a ação que o produz e a prova de que tudo funciona junto.

**Scope:**

**Included:**
- Tela de confirmação e ação de cancelar, só para o dono de evento publicado
- Confirmados passam a estornados e pendentes a cancelados, junto com o evento
- Página de gestão do evento cancelado sem as ações de editar, publicar e cancelar

**Excluded:**
- Aviso ao comprador por e-mail e devolução real de dinheiro
- Reversão do cancelamento
- Exclusão de evento

**Requirements / Business Rules:**
- Só evento publicado pode ser cancelado. O cancelamento é irreversível.
- Evento e ingressos mudam na mesma transação: ou tudo muda, ou nada muda.
- Ingressos recusados continuam recusados. O instante do check-in é mantido.
- Nenhum ingresso de evento cancelado termina pendente ou confirmado, mesmo com compra ou resposta do gateway simultânea.

**Error Handling:**

| Situação | Resposta na tela | Status HTTP |
|---|---|---|
| Cancelar evento em rascunho | `Só evento publicado pode ser cancelado` | 409 |
| Cancelar evento já cancelado | `Evento cancelado não pode ser alterado` | 409 |
| Editar ou publicar evento cancelado, por uma página aberta antes | `Evento cancelado não pode ser alterado` | 409 |
| Evento de outro organizador ou inexistente | `Evento não encontrado` | 404 |
| Participante | `Acesso não permitido` | 403 |
| Visitante | Redireciona para a tela de entrada | 303 |

## 2. Architecture Impact

Componentes afetados: `src/services/event-service.ts`, `src/repositories/event-repository.ts`, `src/http/routes/organizer.ts` e `src/http/views/organizer.ts`.

```mermaid
sequenceDiagram
    participant O as Organizador
    participant S as event-service
    participant B as Postgres
    participant W as payment-worker
    O->>S: cancelar(evento)
    S->>B: transação: trava o evento e confere dono e estado
    S->>B: evento cancelado; pendentes cancelados; confirmados estornados
    S-->>O: página de gestão do evento cancelado
    W->>B: resposta do gateway: só altera ingresso pendente
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Mudança dos ingressos | Na mesma transação do evento, na própria requisição | Processo em segundo plano | A requisição espera a gravação; em troca, o resultado é imediato e nunca fica pela metade |
| Compra simultânea | Mesma trava do evento usada pela compra (F03) | Conferir depois | Cancelamento espera a compra em andamento; em troca, a compra que entrou antes é cancelada junto e a que vem depois encontra o evento fora de venda |
| Resposta do gateway simultânea | Um único `UPDATE` que decide o novo status pelo status atual de cada ingresso | Dois `UPDATE`, um por status | Um comando com `CASE`; em troca, um ingresso confirmado durante o cancelamento também é estornado |
| Confirmação | Tela própria com o aviso e o botão final | Janela do navegador por JavaScript | Uma página a mais; em troca, funciona sem JavaScript, como o resto do produto |

**Assumptions:**
- O check-in já feito não impede o cancelamento: o ingresso confirmado passa a estornado e deixa de contar em Check-ins.
- O início do evento não impede o cancelamento, porque a R11 só exige evento publicado.

## 4. Component Overview

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/repositories/event-repository.ts` | Modified | Acesso aos eventos | Transação de cancelamento, com a trava do evento |
| `src/services/event-service.ts` | Modified | Casos de uso de evento | Cancelar, com respostas distintas para rascunho, cancelado e não encontrado |
| `src/http/routes/organizer.ts` | Modified | Rotas do evento | Tela de confirmação e envio |
| `src/http/views/organizer.ts` | Modified | Página de gestão | Ação `Cancelar evento`; tela de confirmação |

## 5. API Contracts

Rotas de página, só para organizador.

| Method | Path | Success |
|---|---|---|
| GET | `/organizador/eventos/{id}/cancelar` | 200, tela com o aviso `Esta ação não pode ser desfeita` e o botão `Confirmar cancelamento` |
| POST | `/organizador/eventos/{id}/cancelar` | 303 para `/organizador/eventos/{id}` |

A página de gestão do evento publicado mostra o link `Cancelar evento`, que leva à tela de confirmação. A tela tem também o link `Voltar`, para a página de gestão. O `GET` de rascunho ou de evento cancelado responde como o `POST`.

## 6. Data Model

Sem mudança de modelo.

**Transação de cancelamento:**
```sql
SELECT status FROM events WHERE id = $1 AND organizer_id = $2 FOR UPDATE;
UPDATE events SET status = 'cancelled' WHERE id = $1;
UPDATE tickets
   SET status = CASE status WHEN 'pending' THEN 'cancelled' ELSE 'refunded' END
 WHERE event_id = $1 AND status IN ('pending', 'confirmed');
```

O `UPDATE` dos ingressos espera a linha que o worker estiver alterando. O isolamento padrão do Postgres reavalia então a condição e o `CASE` com o status já gravado, e o ingresso recém-confirmado vira estornado. Os comandos convertem os textos para o tipo do status.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `test/integration/cancellation.test.ts` | Integration | Cancelamento e as features afetadas, com Postgres real | Sucesso, falhas e concorrência |

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `pede confirmação e cancela` | Tela e envio | Aviso; evento cancelado; sem editar, publicar e cancelar |
| `muda os ingressos conforme o status` | Um ingresso de cada status | Estornado, cancelado e recusado |
| `recusa rascunho, cancelado e quem não é dono` | Tela e envio | 409, 404, 403 e 303; nada muda |
| `recusa edição e publicação depois do cancelamento` | Página aberta antes | 409; dados intactos |
| `ignora a resposta do gateway que chega depois` | Resposta vencida depois do cancelamento | Status intactos |
| `compras simultâneas não sobrevivem ao cancelamento` | Compras e cancelamento ao mesmo tempo, em rodadas | Nenhum ingresso pendente ou confirmado no fim |
| `resposta do gateway simultânea não confirma` | Worker e cancelamento ao mesmo tempo, em rodadas | Nenhum ingresso pendente ou confirmado no fim |
| `reflete na vitrine, em Meus ingressos, na API, no check-in e no painel` | Fluxo completo | Cada feature com o resultado do contrato |
