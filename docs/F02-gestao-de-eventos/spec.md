# Spec: Gestão de eventos

**Complexity:** medium

## 1. Technical Overview

**What:** a tabela de eventos, os casos de uso de criar, editar, publicar e consultar, e as páginas da área de organizador que os usam: lista, formulário de criação e página de gestão com endereço próprio.

**Why:** compra, vitrine, API, check-in e painel dependem de um evento com lotação, preço e estado. A página de gestão é o lugar em que as próximas features acrescentam check-in, painel e cancelamento.

**Scope:**

**Included:**
- Evento com nome, início, local, lotação, preço, estado e organizador dono
- Criação em rascunho, edição e publicação
- Lista dos eventos do organizador na página `/organizador`
- Página de gestão em `/organizador/eventos/{id}`, só para o dono
- Consulta de evento por identificador, reutilizável pelas próximas features

**Excluded:**
- Ação de cancelar (F08). O estado cancelado já existe no modelo, e a edição e a publicação já o respeitam
- Recusa de lotação menor que as vagas ocupadas (F03, que cria os ingressos)
- Vitrine, API de parceiros, check-in e painel
- Exclusão de evento

**Requirements / Business Rules:**
- Todos os campos são obrigatórios. Nome e local são gravados sem espaços nas pontas.
- O início é informado e exibido no horário de Brasília e tem de ser posterior ao relógio do servidor, ao criar e ao editar.
- A lotação é um inteiro a partir de 1. O preço é maior que zero, com até 2 casas decimais, e é gravado em centavos.
- Evento nasce rascunho. Só rascunho pode ser publicado, e publicado não volta a rascunho.
- Rascunho e publicado podem ser editados; cancelado, não.
- Toda consulta e toda alteração da área de organizador filtram pelo dono no banco. Evento de outro organizador recebe a mesma resposta de evento inexistente.

**Error Handling:**

| Situação | Resposta na tela | Status HTTP |
|---|---|---|
| Nome vazio | `Informe o nome` | 422 |
| Local vazio | `Informe o local` | 422 |
| Início vazio ou que não é uma data válida | `Informe a data e a hora de início` | 422 |
| Início no passado ou no instante atual | `A data de início precisa estar no futuro` | 422 |
| Lotação vazia, menor que 1 ou não inteira | `A lotação precisa ser um número inteiro a partir de 1` | 422 |
| Preço zero ou negativo | `O preço precisa ser maior que zero` | 422 |
| Preço vazio, que não é número ou com mais de 2 casas decimais | `Informe o preço em reais, com até 2 casas decimais` | 422 |
| Lotação ou preço acima do que a coluna guarda | `Informe um valor menor` | 422 |
| Edição ou publicação de evento cancelado | `Evento cancelado não pode ser alterado` | 409 |
| Evento de outro organizador ou inexistente | `Evento não encontrado` | 404 |
| Participante | `Acesso não permitido` | 403 |
| Visitante | Redireciona para a tela de entrada | 303 |

No formulário recusado, todos os valores digitados continuam nos campos, cada mensagem aparece junto ao seu campo e nada é gravado. As situações são verificadas nesta ordem: acesso, evento encontrado, evento cancelado e campos.

## 2. Architecture Impact

Componentes afetados: `prisma/`, `src/domain/`, `src/repositories/`, `src/services/`, `src/http/` e `src/main.ts`.

```mermaid
graph TD
    A[Navegador] --> B["src/http/routes/organizer.ts"]
    B --> C["src/http/middlewares/session.ts (requireOrganizer)"]
    B --> D["src/services/event-service.ts"]
    B --> E["src/http/views/organizer.ts"]
    D --> F["src/domain/event.ts"]
    D --> G["src/repositories/event-repository.ts"]
    G --> H[Postgres]
```

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Preço | Inteiro em centavos | Decimal | Conversão na entrada e na saída; em troca, soma exata e o mesmo valor que a API expõe |
| Fuso | Horário de Brasília fixo na entrada e na exibição; `timestamptz` no banco | Fuso do navegador | Quem está em outro fuso vê o horário de Brasília; em troca, o resultado não depende da máquina |
| Validação | Função pura no domínio, que recebe os textos do formulário e o instante atual | Validar na rota | Um tipo a mais; em troca, a regra é testada sem HTTP e sem banco |
| Campos numéricos | `input` de texto com teclado numérico | `input type="number"` | Sem setas de incremento; em troca, o que foi digitado volta ao campo quando é recusado |
| Troca de estado | `UPDATE` condicionado ao dono e ao estado atual | Ler, decidir e gravar | É preciso distinguir por que nada mudou; em troca, requisições simultâneas não passam por cima do estado |
| Acesso ao evento | Dono no filtro da consulta | Buscar por id e comparar depois | Consulta própria para a área de organizador; em troca, os dados de outro organizador nunca saem do banco |

**Assumptions:**
- A edição valida o formulário inteiro. Um evento que já começou só pode ser editado com um novo início futuro, como pede a R01.
- A publicação não confere o início, porque a R01 só o exige na criação e na edição.
- Publicar um evento já publicado, por exemplo com clique duplo, não muda nada e volta à página de gestão.
- O preço aceita `150`, `150,00`, `150.00` e `1.234,56`. Um ponto seguido de 3 dígitos é separador de milhar.
- A lista fica em ordem de início, do mais próximo ao mais distante.

## 4. Component Overview

**Frontend (HTML no servidor):**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/http/views/form.ts` | New | Campo de formulário | Rótulo, valor e mensagem junto ao campo; sai de `account.ts` para ser reutilizado |
| `src/http/views/format.ts` | New | Formatação | Preço em `R$ 1.234,56`, com espaço comum; data e hora no horário de Brasília |
| `src/http/views/account.ts` | Modified | Telas de conta | Usar o campo comum |
| `src/http/views/organizer.ts` | Modified | Área de organizador | Lista, criação e página de gestão |

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/domain/event.ts` | New | Evento | Tipos e estados; validação dos campos; conversão de preço e de data |
| `src/services/event-service.ts` | New | Casos de uso | Criar, editar, publicar, listar e buscar os eventos do dono |
| `src/repositories/event-repository.ts` | New | Acesso aos eventos | Criar, listar e buscar por dono; alterar com condição de dono e estado |
| `src/http/routes/organizer.ts` | Modified | Rotas da área | Lista, criação, gestão, edição e publicação |
| `src/http/app.ts`, `src/main.ts` | Modified | Composição | Ligar repositório, serviço e rotas |

**Database:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `prisma/schema.prisma` | Modified | Modelo de dados | `Event` e o estado do evento |
| `prisma/migrations/<timestamp>_events/migration.sql` | New | Criação da tabela | Ver seção 6 |

## 5. API Contracts

As rotas são de página: recebem formulário (`application/x-www-form-urlencoded`) e respondem HTML ou redirecionamento. Todas exigem organizador.

| Method | Path | Success |
|---|---|---|
| GET | `/organizador` | 200, lista dos eventos do organizador, com o link `Novo evento` |
| GET | `/organizador/eventos/novo` | 200, formulário de criação |
| POST | `/organizador/eventos` | 303 para `/organizador/eventos/{id}` |
| GET | `/organizador/eventos/{id}` | 200, página de gestão |
| POST | `/organizador/eventos/{id}` | 303 para `/organizador/eventos/{id}` |
| POST | `/organizador/eventos/{id}/publicar` | 303 para `/organizador/eventos/{id}` |

**Endpoints: criação e edição**

| Field | Type | Required | Validation | Rótulo |
|-------|------|----------|------------|-------------|
| `name` | texto | Sim | Não vazio | `Nome` |
| `startsAt` | `AAAA-MM-DDTHH:MM` | Sim | Data existente e futura | `Data e hora de início` |
| `location` | texto | Sim | Não vazio | `Local` |
| `capacity` | texto | Sim | Inteiro a partir de 1 | `Lotação` |
| `price` | texto | Sim | Maior que zero, até 2 casas | `Preço (R$)` |

**Request Example:**
```
name=Show+de+teste&startsAt=2027-01-25T20%3A00&location=Bar+Central&capacity=100&price=150%2C00
```

**Páginas:**
- **Lista:** nome (com link para a gestão), início e estado de cada evento; `Nenhum evento` quando não há nenhum.
- **Gestão:** nome do evento no título, estado (`rascunho`, `publicado` ou `cancelado`), preço formatado, formulário com os valores atuais e botão `Salvar`. O botão `Publicar` só aparece no rascunho. Em evento cancelado, os dados aparecem sem formulário.

## 6. Data Model

**Table: `events`**

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | `text` | No | gerado pelo Prisma (`cuid`) | Primary key |
| `organizer_id` | `text` | No | - | Conta dona do evento |
| `name` | `text` | No | - | Nome |
| `starts_at` | `timestamptz` | No | - | Início |
| `location` | `text` | No | - | Local |
| `capacity` | `integer` | No | - | Lotação |
| `price_cents` | `integer` | No | - | Preço em centavos |
| `status` | `EventStatus` | No | `draft` | `draft`, `published` ou `cancelled` |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | Criação |

**Indexes:**

| Index Name | Columns | Type | Purpose |
|------------|---------|------|---------|
| `events_organizer_id_idx` | `organizer_id` | btree | Lista do organizador |

**Constraints:**

| Constraint | Type | Definition | Purpose |
|------------|------|------------|---------|
| `events_pkey` | PRIMARY KEY | `id` | Identificador |
| `events_organizer_id_fkey` | FOREIGN KEY | `organizer_id REFERENCES accounts(id) ON DELETE RESTRICT` | Evento sempre tem dono |

**Migration Example:**
```sql
CREATE TYPE "EventStatus" AS ENUM ('draft', 'published', 'cancelled');
```

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `src/domain/event.test.ts` | Unit | Validação e conversões | Todas as situações da tabela de erros que vêm do formulário |
| `src/http/views/format.test.ts` | Unit | Preço e data | Milhar, centavos e fuso |
| `test/integration/events.test.ts` | Integration | Rotas de eventos com Postgres real | Sucesso e falhas |

**`src/domain/event.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `aceita dados válidos` | Campos preenchidos | Início em Brasília, preço em centavos, textos sem espaços nas pontas |
| `interpreta o preço` | `150`, `150,00`, `150.00`, `1.234,56` | Centavos corretos |
| `recusa cada campo inválido` | Um caso por situação | Mensagem no campo certo |
| `recusa início no passado e no instante atual` | Relógio fixo | Mensagem de data futura |

**`src/http/views/format.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `formata preço e data` | Valores fixos | `R$ 1.234,56`; hora de Brasília |

**`test/integration/events.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `cria em rascunho e abre a gestão` | Criação válida com a conta da seed | 303; dados gravados; estado rascunho |
| `recusa criação inválida` | Um caso por campo | 422; mensagem; valores mantidos; nada gravado |
| `edita rascunho e publicado` | Edição válida | Dados novos gravados; estado mantido |
| `recusa edição com início no passado` | Edição inválida | 422; dados antigos intactos |
| `publica o rascunho` | Também repetindo a publicação | Estado publicado; sem botão `Publicar` |
| `não altera evento cancelado` | Estado gravado direto no banco | 409; dados intactos |
| `lista só os eventos do organizador` | A e B da seed | Cada um vê os seus |
| `esconde o evento de quem não é dono` | B, participante e visitante, em todas as rotas do evento | 404, 403 e 303; sem dados do evento; nada alterado |
