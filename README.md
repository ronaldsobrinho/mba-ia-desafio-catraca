# Catraca

Venda de ingressos para eventos pequenos, construída por agentes a partir de um brief. Desafio do módulo Desenvolvimento em modo agente, do MBA em Engenharia de Software com IA da FullCycle.

## Como rodar

Pré-requisitos: Linux, macOS ou WSL, com Docker, Git e Node.js LTS.

| Para | Comando |
|---|---|
| Subir | `./scripts/init.sh` |
| Derrubar | `./scripts/stop.sh` |
| Rodar os gates | `./scripts/run-gates.sh` |

Se a porta 3100 estiver ocupada, suba com `APP_PORT=<porta> ./scripts/init.sh`.

## Endereços

- Produto (`$WEB`): `http://localhost:3100`
- API de parceiros (`$API`): `http://localhost:3100`

## Origem das skills

As skills em `.claude/` vêm de [devfullcycle/mba-ia-videomax-harness-scaffold](https://github.com/devfullcycle/mba-ia-videomax-harness-scaffold), material do curso, com ajustes para este desafio marcados como "project adjustment".
