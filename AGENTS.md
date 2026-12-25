# Catraca — porta de entrada dos agentes

Venda de ingressos para eventos pequenos: vitrine, API de parceiros, check-in e painel. Um processo Node.js (Express + Prisma, TypeScript) serve as páginas, a API e o worker de pagamento; o banco é Postgres. Tudo roda em container.

## Comandos

| Para | Comando |
|---|---|
| Subir | `./scripts/init.sh` |
| Derrubar | `./scripts/stop.sh` |
| Derrubar e apagar o banco | `./scripts/stop.sh --clean` |
| Rodar os gates | `./scripts/run-gates.sh` |
| Rodar a seed com o produto no ar | `./scripts/seed.sh` |

- Na `main`, o produto fica em `http://localhost:3100`. Em outra branch, projeto do Compose, banco e porta são próprios; o `init.sh` mostra o endereço. Assim as worktrees rodam ao mesmo tempo. `APP_PORT` força uma porta.
- O log da aplicação fica em `.pids/backend.log`.
- Os gates usam um banco próprio e não dependem do produto no ar.
- Suba a aplicação só pelo `init.sh`.

## Gates

Tipos, lint, camadas, testes unitários (`src/**/*.test.ts`) e testes de integração com Postgres real (`test/integration/`). Precisam passar antes de declarar um trabalho pronto e na `main` depois de cada merge.

## Camadas

| Pasta | Papel | Não importa |
|---|---|---|
| `src/config/` | Único lugar que lê `process.env` | — |
| `src/domain/` | Regras puras | As outras camadas |
| `src/repositories/` | Acesso ao banco | — |
| `src/services/` | Casos de uso | Express, `src/http/` |
| `src/http/` | Rotas e páginas | Prisma, `src/repositories/` |
| `src/jobs/` | Worker | — |
| `src/main.ts` | Liga as partes | — |

## Regras do projeto

- As regras do produto são R01 a R13, em `docs/brief.md`. Os textos de tela entre crases e o contrato da API são literais.
- Artefatos e textos de tela em português; código em inglês.
- Mudança de modelo do banco vai com a migration do Prisma no mesmo commit.
- Toda feature que consome algo de outra tem teste provando que o dado chega ao destino.
- Teste de concorrência roda contra o Postgres real, nunca com banco simulado.
- O modo padrão usa o gateway de pagamento simulado, sem nenhuma chave.
- Quem implementa não avalia. A avaliação roda em contexto separado, contra o `contract.md` da feature.
- Relatório de avaliação commitado não é alterado; nova avaliação gera novo arquivo.
- Cada feature tem a sua branch, `feat/F<ID>-<nome>`, e chega à `main` por PR.
- Arquivo temporário não entra no repositório.

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| Regras do produto | `docs/brief.md` |
| PRD, com features, dependências e waves | `docs/PRD.md` |
| Estado do projeto | `docs/prd_progress.json` |
| Spec, plano, contrato e relatórios de cada feature | `docs/F<ID>-<nome>/` |
| Skills dos agentes | `.claude/skills/` |
| Harness | `scripts/`, `docker-compose.yml`, `docker-compose.gates.yml`, `Dockerfile` |
