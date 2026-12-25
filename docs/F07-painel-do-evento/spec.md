# Spec: Painel do evento

**Complexity:** low

## 1. Technical Overview

**What:** a seção de painel na página de gestão do evento, com seis números calculados do estado dos ingressos.

**Why:** o organizador acompanha a venda e a entrada por esses números. Eles saem sempre dos ingressos, sem totais guardados, para não divergir de cancelamento, recusa ou check-in.

**Scope:**

**Included:**
- Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados na página de gestão
- Soma das vendas da vitrine e da API

**Excluded:**
- Gráficos, histórico, exportação e separação por canal
- Atualização em tempo real

**Requirements / Business Rules:**
- Confirmados: ingressos confirmados, com ou sem check-in.
- Pendentes: ingressos pendentes.
- Check-ins: ingressos confirmados que já fizeram check-in. Estornado com check-in não conta.
- Vagas disponíveis: lotação menos pendentes e confirmados; zero em evento cancelado.
- Receita: soma do preço pago nos ingressos confirmados.
- Estornados: ingressos estornados.

**Error Handling:** o painel faz parte da página de gestão e herda as respostas dela: 404 com `Evento não encontrado` para outro organizador, 403 com `Acesso não permitido` para participante e 303 para a tela de entrada para visitante.

## 2. Architecture Impact

Componentes afetados: `src/services/`, `src/repositories/ticket-repository.ts`, `src/http/` e `src/main.ts`.

```mermaid
graph TD
    A["src/http/routes/organizer.ts"] --> B["src/services/dashboard-service.ts"]
    B --> C["src/repositories/ticket-repository.ts"]
    B --> D["src/domain/ticket.ts (vagas, F03)"]
    C --> E[Postgres]
    A --> F["src/http/views/dashboard.ts"]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Cálculo | Uma única consulta agrupada, a cada abertura da página | Totais guardados no evento | Soma refeita a cada carga; em troca, os números nunca divergem dos ingressos |
| Consistência | Os cinco números de ingresso saem do mesmo comando | Uma consulta por número | Nenhum; não há como um ingresso contar em dois números |
| Vagas | Mesmo cálculo de vagas da F03 | Fórmula própria no painel | Nenhum; painel, vitrine e API mostram o mesmo valor |

**Assumptions:**
- O painel aparece também no rascunho, com zeros e a lotação em Vagas disponíveis.
- O painel aparece em toda resposta que mostra a página de gestão, inclusive na de formulário recusado, com os dados gravados.

## 4. Component Overview

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/services/dashboard-service.ts` | New | Painel | Montar os seis números de um evento |
| `src/repositories/ticket-repository.ts` | Modified | Acesso aos ingressos | Contagem e soma por status |
| `src/http/views/dashboard.ts` | New | Seção do painel | Rótulos e valores |
| `src/http/views/organizer.ts` | Modified | Página de gestão | Receber a seção do painel |
| `src/http/routes/organizer.ts` | Modified | Rotas do evento | Carregar o painel junto com o evento |
| `src/http/app.ts`, `src/main.ts` | Modified | Composição | Ligar o serviço |

## 5. API Contracts

Nenhuma rota nova. `GET /organizador/eventos/{id}` passa a mostrar a seção `Painel`, com os rótulos `Confirmados`, `Pendentes`, `Check-ins`, `Vagas disponíveis`, `Receita` e `Estornados`, nesta ordem, cada um seguido do seu valor. A receita usa o formato `R$ 350,00`.

## 6. Data Model

Sem mudança de modelo. Usa as tabelas `events` (F02) e `tickets` (F03).

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `test/integration/dashboard.test.ts` | Integration | Painel com Postgres real | Os seis números em cada situação |

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `evento sem vendas` | Publicado de lotação 5 | Vagas 5, `R$ 0,00` e zeros |
| `soma os dois canais e os dois preços` | Compras e resposta do gateway, com mudança de preço | Confirmados 3, vagas 0, `R$ 350,00` |
| `cada status conta no número certo` | Um ingresso de cada status, com e sem check-in | Receita só dos confirmados; estornado com check-in fora de Check-ins |
| `evento cancelado não tem vaga` | Estado gravado direto no banco | Vagas 0 |
| `acompanha a lotação` | Lotação aumentada na página | Vagas aumentam na mesma quantidade |
| `não aparece para quem não é dono` | Outro organizador, participante e visitante | Sem rótulos nem valores |
