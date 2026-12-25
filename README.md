# Catraca

Venda de ingressos para eventos pequenos, construída por agentes a partir de um brief. Desafio do módulo Desenvolvimento em modo agente, do MBA em Engenharia de Software com IA da FullCycle.

## Como rodar

Pré-requisitos: Linux, macOS ou WSL, com Docker, Git e Node.js LTS.

| Para | Comando |
|---|---|
| Subir | `./scripts/init.sh` |
| Rodar a seed com o produto no ar | `./scripts/seed.sh` |
| Derrubar | `./scripts/stop.sh` |
| Rodar os gates | `./scripts/run-gates.sh` |

Se a porta 3100 estiver ocupada, suba com `APP_PORT=<porta> ./scripts/init.sh`.

## Credenciais

A subida já carrega estas contas. A senha das três é `catraca123`.

| Conta | E-mail | Papel |
|---|---|---|
| Organizador A | `organizador.a@example.com` | organizador |
| Organizador B | `organizador.b@example.com` | organizador |
| Participante | `participante@example.com` | participante |

Chave de parceiro (`$KEY`), pública e só para uso local, enviada no cabeçalho `X-Api-Key`:

```
catraca-parceiro-local
```

Com o produto no ar, `./scripts/seed.sh` roda a seed de novo: não duplica contas e restaura o nome, o papel e a senha das três.

## Endereços

- Produto (`$WEB`): `http://localhost:3100`
- API de parceiros (`$API`): `http://localhost:3100`

Em outra branch que não a `main`, a porta é outra: o `./scripts/init.sh` mostra o endereço.

## API de parceiros

Toda chamada leva o cabeçalho `X-Api-Key`, com a chave de parceiro.

| Rota | Para |
|---|---|
| `GET /api/partner/events` | Listar os eventos à venda |
| `POST /api/partner/events/{eventId}/purchases`, com `{"buyerEmail","cardNumber"}` em JSON | Comprar um ingresso |
| `GET /api/partner/tickets/{ticketId}` | Consultar um ingresso |

```bash
curl -H 'X-Api-Key: catraca-parceiro-local' http://localhost:3100/api/partner/events
```

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| Entrada dos agentes | [AGENTS.md](AGENTS.md) |
| Regras do produto (R01 a R13) | [docs/brief.md](docs/brief.md) |
| PRD, com features, dependências e waves | [docs/PRD.md](docs/PRD.md) |
| Arquivo de estado | [docs/prd_progress.json](docs/prd_progress.json) |

A pasta de cada feature tem `spec.md`, `plan.md`, `contract.md` e os relatórios `eval-report-<data>.md`, com as capturas de tela ao lado.

| Feature | Wave | Pasta | PR |
|---|---|---|---|
| F01 Base e contas | 1 | [docs/F01-base-e-contas](docs/F01-base-e-contas) | [#1](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/1) |
| F02 Gestão de eventos | 2 | [docs/F02-gestao-de-eventos](docs/F02-gestao-de-eventos) | [#2](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/2) |
| F03 Motor de compra e pagamento | 3 | [docs/F03-motor-de-compra](docs/F03-motor-de-compra) | [#3](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/3) |
| F04 Vitrine e Meus ingressos | 4 | [docs/F04-vitrine-e-meus-ingressos](docs/F04-vitrine-e-meus-ingressos) | [#7](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/7) |
| F05 API de parceiros | 4 | [docs/F05-api-de-parceiros](docs/F05-api-de-parceiros) | [#4](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/4) |
| F06 Check-in | 4 | [docs/F06-check-in](docs/F06-check-in) | [#5](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/5) |
| F07 Painel do evento | 4 | [docs/F07-painel-do-evento](docs/F07-painel-do-evento) | [#6](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/6) |
| F08 Cancelamento de evento | 5 | [docs/F08-cancelamento-de-evento](docs/F08-cancelamento-de-evento) | [#8](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/8) |

A wave 4 foi a paralela: F04, F05, F06 e F07 foram implementadas ao mesmo tempo, cada uma na sua branch e worktree, e integradas pelos PRs [#4](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/4), [#5](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/5), [#6](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/6) e [#7](https://github.com/ronaldsobrinho/mba-ia-desafio-catraca/pull/7).

## Decisões

**Stack.** Um processo Node.js com TypeScript, Express e Prisma, e Postgres como banco. Páginas, API de parceiros e worker de pagamento ficam no mesmo processo, então só há a aplicação e o banco para subir. O Postgres foi escolhido pelas transações com trava de linha, de que a R07 depende. As páginas são geradas no servidor, sem etapa de build de front-end.

**R07 sob concorrência.** Cada compra é uma transação que primeiro trava a linha do evento com `SELECT … FOR UPDATE`, depois conta os ingressos pendentes e confirmados e só então grava o ingresso. Compras do mesmo evento passam uma por vez; eventos diferentes não esperam uns pelos outros. Vitrine e API usam a mesma operação. Editar a lotação e cancelar o evento usam a mesma trava. A transação está em [ticket-repository.ts](src/repositories/ticket-repository.ts).

**Resposta assíncrona do gateway.** A compra grava, na mesma transação do ingresso, a resposta que o gateway simulado vai dar e a hora em que ela chega, e responde na hora com o ingresso pendente. Um worker aplica as respostas vencidas a cada 200 ms. Como a resposta fica no banco, ela não se perde se o produto reiniciar. O worker só altera ingresso pendente: a resposta que chega depois do cancelamento é descartada. O número do cartão não é gravado. O código está em [simulated-gateway.ts](src/domain/simulated-gateway.ts) e [payment-worker.ts](src/jobs/payment-worker.ts).

**Avaliação isolada do implementador.** Cada avaliação rodou em uma sessão nova do Claude Code, de contexto vazio, aberta depois do fim da implementação. O avaliador recebeu o contrato da feature e o produto no ar, exercitou cada item pelo navegador ou por HTTP e não tinha permissão para fazer commit. Cada relatório entrou em um commit só dele e não foi alterado depois.

## Origem das skills

As skills em `.claude/` vêm de [devfullcycle/mba-ia-videomax-harness-scaffold](https://github.com/devfullcycle/mba-ia-videomax-harness-scaffold), material do curso, com ajustes para este desafio marcados como "project adjustment".
