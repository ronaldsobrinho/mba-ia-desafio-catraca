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

## Contas da seed

A subida já carrega estas contas. A senha das três é `catraca123`.

| Conta | E-mail | Papel |
|---|---|---|
| Organizador A | `organizador.a@example.com` | organizador |
| Organizador B | `organizador.b@example.com` | organizador |
| Participante | `participante@example.com` | participante |

Com o produto no ar, `./scripts/seed.sh` roda a seed de novo: não duplica contas e restaura o nome, o papel e a senha das três.

## Endereços

- Produto (`$WEB`): `http://localhost:3100`
- API de parceiros (`$API`): `http://localhost:3100`

Em outra branch que não a `main`, a porta é outra: o `./scripts/init.sh` mostra o endereço.

## API de parceiros

Toda chamada leva o cabeçalho `X-Api-Key`. A chave (`$KEY`) é pública, para uso local:

```
catraca-parceiro-local
```

| Rota | Para |
|---|---|
| `GET /api/partner/events` | Listar os eventos à venda |
| `POST /api/partner/events/{eventId}/purchases`, com `{"buyerEmail","cardNumber"}` em JSON | Comprar um ingresso |
| `GET /api/partner/tickets/{ticketId}` | Consultar um ingresso |

```bash
curl -H 'X-Api-Key: catraca-parceiro-local' http://localhost:3100/api/partner/events
```

## Origem das skills

As skills em `.claude/` vêm de [devfullcycle/mba-ia-videomax-harness-scaffold](https://github.com/devfullcycle/mba-ia-videomax-harness-scaffold), material do curso, com ajustes para este desafio marcados como "project adjustment".
