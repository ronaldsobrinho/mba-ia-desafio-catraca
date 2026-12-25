# Spec: Base e contas

**Complexity:** medium

## 1. Technical Overview

**What:** a base da aplicação sobre o harness existente: layout e rotas das páginas, tabela de contas, sessão, controle de acesso por papel e seed. Entrega cadastro, entrada, saída e a página inicial da área de organizador.

**Why:** todas as outras features dependem de saber quem está logado e qual é o papel da conta. O harness já sobe a aplicação com o Postgres, mas ainda não tem modelo de dados, páginas nem contas.

**Scope:**

**Included:**
- Contas de participante e de organizador, com e-mail único
- Cadastro de participante, entrada e saída
- Sessão guardada no banco e identificada por cookie
- Controle de acesso reutilizável pelas próximas features: exigir login e exigir papel de organizador
- Página inicial da área de organizador, ainda sem eventos
- Layout comum das páginas, com navegação e opção de sair
- Seed de 2 organizadores e 1 participante, executada na subida e também sob demanda
- Comandos de subir, derrubar e gates atendendo aos critérios com a seed incluída
- Seção de credenciais no README

**Excluded:**
- Lista e gestão de eventos, vitrine e compra
- Chave da API de parceiros
- Recuperação de senha, edição e exclusão de conta

**Requirements / Business Rules:**
- O cadastro cria sempre conta de participante. Um campo de papel enviado no formulário é ignorado.
- Nome, e-mail e senha são obrigatórios. Nome e e-mail são gravados sem espaços nas pontas; o e-mail, em minúsculas. A senha não é alterada.
- Uma sessão pertence a uma conta. Sair invalida a sessão no servidor, não só o cookie.
- Ao entrar, o organizador vai para a área de organizador e o participante, para a página inicial.

**Error Handling:**

| Situação | Resposta na tela | Status HTTP |
|---|---|---|
| Nome vazio | `Informe o nome` | 422 |
| E-mail vazio ou mal formado | `Informe um e-mail válido` | 422 |
| Senha vazia no cadastro | `Informe a senha` | 422 |
| E-mail já cadastrado, inclusive em cadastros simultâneos | `Este e-mail já está cadastrado` | 409 |
| E-mail inexistente ou senha errada na entrada | `E-mail ou senha incorretos` | 401 |
| Participante na área de organizador | `Acesso não permitido` | 403 |
| Visitante na área de organizador | Redireciona para a tela de entrada | 303 |

No cadastro recusado, nome e e-mail continuam preenchidos; a senha, não.

## 2. Architecture Impact

Componentes afetados: `prisma/`, `src/domain/`, `src/repositories/`, `src/services/`, `src/http/`, `src/main.ts`, `scripts/` e `Dockerfile`.

```mermaid
graph TD
    A[Navegador] --> B["src/http/app.ts"]
    B --> C["src/http/middlewares/session.ts"]
    C --> D["src/http/routes/account.ts"]
    C --> E["src/http/routes/organizer.ts"]
    D --> F["src/services/auth-service.ts"]
    C --> F
    F --> G["src/repositories/account-repository.ts"]
    F --> H["src/repositories/session-repository.ts"]
    G --> I[Postgres]
    H --> I
    J["prisma/seed.ts"] --> I
```

`src/main.ts` cria os repositórios, entrega-os aos serviços e entrega os serviços às rotas. Assim as camadas verificadas nos gates são respeitadas: `src/http/` não importa repositório e `src/services/` não importa Express.

## 3. Technical Decisions

| Decision | Chosen Approach | Alternative Considered | Trade-off |
|----------|----------------|----------------------|-----------|
| Sessão | Identificador aleatório no cookie e registro no Postgres | JWT no cookie | Uma consulta ao banco por requisição; em troca, sair invalida a sessão de fato e não há chave secreta para configurar |
| Guarda do identificador de sessão | O banco guarda só o hash SHA-256 do identificador | Guardar o próprio identificador | Um hash por requisição; em troca, ler a tabela não permite usar as sessões |
| Senha | Hash com `bcryptjs`, custo 10 | `scrypt` do Node | Uma dependência nova; em troca, API pronta para gerar e conferir o hash, com sal embutido, sem compilação nativa na instalação |
| Páginas | HTML montado no servidor por funções TypeScript, com escape automático dos valores | Motor de templates ou front separado | Marcação dentro do código; em troca, nenhuma etapa de build e os tipos são verificados nos gates |
| Formulários | `POST` de formulário com redirecionamento 303 no sucesso | Requisições via JavaScript | Recarrega a página, o que o PRD aceita |
| Requisição forjada de outro site | Cookie `SameSite=Lax` e ações só por `POST` | Token por formulário | Depende do navegador respeitar o atributo |
| Seed | Gravação por e-mail que cria ou restaura a conta | Criar só se não existir | Rodar a seed desfaz mudanças nas 3 contas; em troca, as credenciais do README sempre valem |

**Assumptions:**
- A sessão não expira por tempo: vale até a pessoa sair ou o navegador descartar o cookie de sessão. O PRD não define prazo.
- Não há tamanho mínimo de senha, porque o PRD só exige que ela seja preenchida.
- As contas da seed usam e-mails do domínio reservado `example.com` e senhas públicas, documentadas no README.
- Quem já está logado e abre o cadastro ou a entrada vai para a sua página inicial.
- A página inicial `/` mostra só o layout e o nome do produto; a vitrine a substitui em outra feature.

## 4. Component Overview

**Frontend (HTML no servidor):**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/http/views/html.ts` | New | Montagem segura de HTML | Escapar valores; compor trechos |
| `src/http/views/layout.ts` | New | Layout comum | Navegação conforme o papel; nome de quem está logado; botão `Sair` |
| `src/http/views/account.ts` | New | Telas de cadastro e entrada | Formulários; mensagem de erro junto ao campo |
| `src/http/views/organizer.ts` | New | Área de organizador | Página inicial da área |
| `src/http/views/message.ts` | New | Página de mensagem | Acesso não permitido e página não encontrada |

**Backend:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `src/domain/account.ts` | New | Conta e papel | Tipos; normalização de nome e e-mail |
| `src/services/auth-service.ts` | New | Casos de uso de conta | Cadastrar, entrar, sair, identificar a conta pela sessão |
| `src/repositories/account-repository.ts` | New | Acesso às contas | Buscar por e-mail; criar; sinalizar e-mail duplicado |
| `src/repositories/session-repository.ts` | New | Acesso às sessões | Criar, buscar com a conta e apagar |
| `src/http/middlewares/session.ts` | New | Sessão e acesso | Ler o cookie; expor a conta à rota; exigir organizador |
| `src/http/routes/account.ts` | New | Rotas de conta | Validar formulário; gravar e apagar o cookie; redirecionar |
| `src/http/routes/organizer.ts` | New | Rotas da área de organizador | Página inicial, só para organizador |
| `src/http/app.ts` | Modified | Montagem da aplicação | Registrar leitura de formulário, sessão, rotas e tratamento de erro |
| `src/main.ts` | Modified | Composição | Ligar repositórios, serviços e rotas |

**Database e harness:**

| File Path | New/Modified | Purpose | Key Responsibilities |
|-----------|--------------|---------|---------------------|
| `prisma/schema.prisma` | Modified | Modelo de dados | `Account`, `Session` e o papel da conta |
| `prisma/migrations/<timestamp>_accounts/migration.sql` | New | Criação das tabelas | Ver seção 6 |
| `prisma/seed.ts` | New | Contas iniciais | Criar ou restaurar as 3 contas; informar o total por papel |
| `scripts/seed.sh` | New | Seed sob demanda | Rodar a seed no produto que está no ar |
| `Dockerfile` | Modified | Subida | Rodar migrations, seed e aplicação, nesta ordem |
| `package.json` | Modified | Dependência e script | `bcryptjs` e o script da seed |
| `README.md`, `AGENTS.md` | Modified | Documentação | Credenciais da seed; comando `scripts/seed.sh` |

## 5. API Contracts

As rotas são de página: recebem formulário (`application/x-www-form-urlencoded`) e respondem HTML ou redirecionamento. Não há JSON.

| Method | Path | Authentication | Success |
|---|---|---|---|
| GET | `/` | Nenhuma | 200, página inicial |
| GET | `/cadastro` | Nenhuma | 200, formulário |
| POST | `/cadastro` | Nenhuma | 303 para `/`, com cookie de sessão |
| GET | `/entrar` | Nenhuma | 200, formulário |
| POST | `/entrar` | Nenhuma | 303 para `/organizador` ou `/`, com cookie de sessão |
| POST | `/sair` | Nenhuma | 303 para `/`, com o cookie apagado |
| GET | `/organizador` | Organizador | 200, área de organizador |

**Endpoint: cadastro (`POST /cadastro`)**

| Field | Type | Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `name` | texto | Sim | Não vazio depois de remover espaços das pontas | Nome |
| `email` | texto | Sim | Formato de e-mail | Identifica a conta |
| `password` | texto | Sim | Não vazia | Senha |

**Request Example:**
```
name=Ana+Lima&email=ana%40example.com&password=segredo
```

**Endpoint: entrada (`POST /entrar`)**

| Field | Type | Required | Validation | Description |
|-------|------|----------|------------|-------------|
| `email` | texto | Sim | Comparado em minúsculas | E-mail da conta |
| `password` | texto | Sim | Comparada com o hash | Senha |

Campo ausente ou vazio na entrada recebe a mesma resposta de senha errada.

**Cookie:** `catraca_session`, com `HttpOnly`, `SameSite=Lax` e `Path=/`, sem data de expiração. Sem `Secure`, porque o produto roda só em HTTP local.

**Error Codes:** ver a tabela Error Handling na seção 1. Toda resposta de erro é uma página HTML com a mensagem.

## 6. Data Model

**Table: `accounts`**

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `id` | `text` | No | gerado pelo Prisma (`cuid`) | Primary key |
| `name` | `text` | No | - | Nome |
| `email` | `text` | No | - | E-mail em minúsculas |
| `password_hash` | `text` | No | - | Hash da senha |
| `role` | `AccountRole` | No | `participant` | `participant` ou `organizer` |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | Criação |

**Table: `sessions`**

| Column | Type | Nullable | Default | Description |
|--------|------|----------|---------|-------------|
| `token_hash` | `text` | No | - | Primary key; hash do identificador do cookie |
| `account_id` | `text` | No | - | Conta dona da sessão |
| `created_at` | `timestamptz` | No | `CURRENT_TIMESTAMP` | Criação |

**Indexes:**

| Index Name | Columns | Type | Purpose |
|------------|---------|------|---------|
| `accounts_email_key` | `email` | btree único | E-mail único, inclusive em cadastros simultâneos |
| `sessions_account_id_idx` | `account_id` | btree | Sessões de uma conta |

**Constraints:**

| Constraint | Type | Definition | Purpose |
|------------|------|------------|---------|
| `accounts_pkey` | PRIMARY KEY | `id` | Identificador |
| `sessions_pkey` | PRIMARY KEY | `token_hash` | Identificador |
| `sessions_account_id_fkey` | FOREIGN KEY | `account_id REFERENCES accounts(id) ON DELETE CASCADE` | Sessão sempre tem conta |

**Migration Example:**
```sql
CREATE TYPE "AccountRole" AS ENUM ('participant', 'organizer');

CREATE TABLE "accounts" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "AccountRole" NOT NULL DEFAULT 'participant',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "accounts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "accounts_email_key" ON "accounts"("email");
```

**Contas da seed:**

| Conta | Nome | E-mail | Papel |
|---|---|---|---|
| Organizador A | Organizador A | `organizador.a@example.com` | `organizer` |
| Organizador B | Organizador B | `organizador.b@example.com` | `organizer` |
| Participante | Participante | `participante@example.com` | `participant` |

A senha das três é `catraca123`.

## 7. Testing Strategy

| Test File | Test Type | Target | Coverage Goal |
|-----------|-----------|--------|---------------|
| `src/domain/account.test.ts` | Unit | Normalização | Todos os casos |
| `src/services/auth-service.test.ts` | Unit | Casos de uso, com repositórios falsos | Sucesso e falhas |
| `src/http/views/html.test.ts` | Unit | Escape de HTML | Todos os casos |
| `test/integration/account.test.ts` | Integration | Rotas de conta com Postgres real | Sucesso e falhas |
| `test/integration/organizer-access.test.ts` | Integration | Controle de acesso | Os 3 perfis |
| `test/integration/seed.test.ts` | Integration | Seed | Execução repetida |

**`src/domain/account.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `normaliza nome e e-mail` | Espaços e maiúsculas | Nome sem espaços nas pontas; e-mail em minúsculas |

**`src/services/auth-service.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `cadastra sempre como participante` | Cadastro válido | Papel de participante; senha não fica em texto |
| `entra com a senha certa` | Entrada válida | Cria sessão da conta |
| `recusa senha errada e e-mail inexistente` | Entrada inválida | Mesmo resultado nos dois casos; nenhuma sessão |
| `sair invalida a sessão` | Saída | O identificador deixa de identificar a conta |

**`src/http/views/html.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `escapa valores interpolados` | Valor com marcação | Aparece como texto, não como elemento |

**`test/integration/account.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `cadastra, sai e entra de novo` | Fluxo completo | Redirecionamentos; cookie; nome no layout |
| `recusa cadastro inválido` | Um caso por campo | 422; mensagem; nenhuma conta criada |
| `recusa e-mail já cadastrado` | Também com maiúsculas diferentes | 409; conta original intacta |
| `aceita só um de dois cadastros simultâneos` | Mesmo e-mail | Um 303 e um 409; uma conta |
| `ignora papel enviado no cadastro` | Campo extra `role` | Conta criada como participante |
| `cookie antigo não vale depois de sair` | Reuso do cookie | Tratado como visitante |

**`test/integration/organizer-access.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `organizador acessa` | Conta da seed | 200 |
| `participante não acessa` | Participante logado | 403; `Acesso não permitido` |
| `visitante vai para a entrada` | Sem cookie | 303 para `/entrar` |

**`test/integration/seed.test.ts`**

| Test Function | Description | Assertions |
|---------------|-------------|------------|
| `roda duas vezes sem duplicar` | Duas execuções | 2 organizadores e 1 participante da seed |
| `restaura a senha da conta` | Senha alterada antes | A senha documentada volta a valer |
