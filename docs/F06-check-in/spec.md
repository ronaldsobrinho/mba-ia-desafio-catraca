# Spec: Check-in

**Complexity:** medium

## 1. Technical Overview

**What:** o campo de check-in na página de gestão do evento e a operação que decide a situação do código e registra a entrada.

**Why:** é a conferência na porta. Um ingresso não pode liberar duas entradas, e só ingresso confirmado do próprio evento entra.

**Scope:**

**Included:**
- Formulário de check-in na página de gestão, com a mensagem de cada situação
- Registro do check-in uma única vez por ingresso
- Mesmo comportamento em evento cancelado, que o modelo já prevê

**Excluded:**
- Leitura por câmera, desfazer check-in e lista de presença
- Contagem de check-ins (F07) e ação de cancelar (F08)

**Requirements / Business Rules:**
- Vale a primeira situação verdadeira: código inexistente ou de outro evento, evento cancelado, ingresso não confirmado, ingresso já utilizado, entrada liberada.
- Só `Entrada liberada` grava, e grava só o instante do check-in. O status do ingresso não muda.
- O código é comparado sem espaços nas pontas e em maiúsculas.
- Só o organizador dono faz check-in no evento.

**Error Handling:**

| Situação | Resposta na tela | Status HTTP |
|---|---|---|
| Código inexistente ou de outro evento | `Ingresso inválido para este evento` | 200 |
| Evento cancelado | `Evento cancelado` | 200 |
| Ingresso não confirmado | `Ingresso não confirmado` | 200 |
| Ingresso com check-in já feito | `Ingresso já utilizado` | 200 |
| Nenhuma das anteriores | `Entrada liberada` | 200 |
| Código vazio | `Informe o código do ingresso` | 422 |
| Evento de outro organizador ou inexistente | `Evento não encontrado` | 404 |
| Participante | `Acesso não permitido` | 403 |
| Visitante | Redireciona para a tela de entrada | 303 |

## 2. Architecture Impact

Componentes afetados: `src/domain/`, `src/services/`, `src/repositories/ticket-repository.ts`, `src/http/` e `src/main.ts`.

```mermaid
graph TD
    A[Navegador] --> B["src/http/routes/check-in.ts"]
    B --> C["src/services/event-service.ts (dono do evento)"]
    B --> D["src/services/check-in-service.ts"]
    D --> E["src/domain/check-in.ts"]
    D --> F["src/repositories/ticket-repository.ts"]
    F --> G[Postgres]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Entrada única | `UPDATE` condicionado a ingresso confirmado e sem check-in; se nada mudou, a situação é avaliada de novo | Trava na leitura | Uma leitura a mais quando dois chegam juntos; em troca, nenhuma trava fica aberta e um cancelamento simultâneo também é respeitado |
| Ordem das situações | Função pura no domínio | Condições na rota | Um arquivo a mais; em troca, a ordem é testada sem banco |
| Mensagem | Na própria resposta do envio, com a página de gestão completa | Redirecionamento com o resultado no endereço | Recarregar reenvia o formulário; em troca, um endereço copiado nunca mostra `Entrada liberada` sem check-in |
| Endereço depois do envio | `GET` em `/check-in` redireciona para a página de gestão | Sem rota | Uma rota a mais; em troca, o endereço da barra continua servindo |

**Assumptions:**
- O campo recebe o foco depois do envio, vazio, para o próximo código.

## 4. Component Overview

**Frontend (HTML no servidor):**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/http/views/check-in.ts` | New | Seção de check-in | Campo, botão e mensagem |
| `src/http/views/organizer.ts` | Modified | Página de gestão | Receber a seção de check-in |

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/domain/check-in.ts` | New | Situações | Avaliar a primeira situação verdadeira |
| `src/services/check-in-service.ts` | New | Check-in | Normalizar o código, avaliar e registrar |
| `src/repositories/ticket-repository.ts` | Modified | Acesso aos ingressos | Ingresso por código no evento; registro condicionado |
| `src/http/routes/check-in.ts` | New | Rota de check-in | Conferir o dono e responder com a página de gestão |
| `src/http/app.ts`, `src/main.ts` | Modified | Composição | Ligar serviço e rota |

## 5. API Contracts

Rotas de página, só para organizador.

| Method | Path | Success |
|---|---|---|
| POST | `/organizador/eventos/{id}/check-in` | 200, página de gestão com a mensagem da situação |
| GET | `/organizador/eventos/{id}/check-in` | 303 para `/organizador/eventos/{id}` |

| Field | Type | Required | Validation | Rótulo |
|-------|------|----------|------------|-------------|
| `code` | texto | Sim | Não vazio | `Código do ingresso` |

O botão se chama `Fazer check-in`.

## 6. Data Model

Sem mudança de modelo. Usa `tickets.checked_in_at`, criado na F03.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `src/domain/check-in.test.ts` | Unit | Ordem das situações | Todas, inclusive combinações |
| `test/integration/check-in.test.ts` | Integration | Rota com Postgres real | Sucesso e falhas |

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `avalia as situações em ordem` | Combinações de evento e ingresso | A primeira verdadeira |
| `não confirma antes do gateway e libera depois` | Compra e resposta do gateway | Mensagens; status continua confirmado; instante gravado |
| `libera uma vez só` | Mesmo código duas vezes | `Ingresso já utilizado`; instante não muda |
| `libera um de vários check-ins simultâneos` | 10 envios do mesmo código | 1 liberado e 9 já utilizados |
| `recusa código inexistente e de outro evento` | Os dois casos | Mensagem; nada gravado |
| `responde em evento cancelado` | Código do evento e código inexistente | Mensagens na ordem da regra |
| `não atende quem não é dono` | Outro organizador, participante e visitante | 404, 403 e 303; nada gravado |
