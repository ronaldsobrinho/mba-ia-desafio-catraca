# Catraca — regras do produto

Referência das regras R01–R13 citadas no PRD e nos contratos. É uma reescrita, com palavras próprias, do brief do desafio "Catraca: do brief ao produto em modo agente" (MBA em Engenharia de Software com IA, FullCycle). Rótulos, mensagens de tela e o contrato da API estão literais, porque são verificados assim. Em caso de dúvida, vale o enunciado na plataforma.

## Perfis

| Perfil | Como entra | O que faz |
|---|---|---|
| Visitante | Sem login | Vê a vitrine |
| Participante | Cria a própria conta (nome, e-mail, senha) | Compra ingressos e vê os próprios |
| Organizador | Conta criada só pela seed | Cria e opera os próprios eventos |
| Parceiro | Chave no cabeçalho `X-Api-Key` | Vende ingressos pela API |

## Status do ingresso

| Rótulo na tela | Valor na API | Quando |
|---|---|---|
| pendente | `pending` | Comprado, sem resposta do gateway |
| confirmado | `confirmed` | Gateway aprovou |
| recusado | `declined` | Gateway recusou |
| cancelado | `cancelled` | Era pendente e o evento foi cancelado |
| estornado | `refunded` | Era confirmado e o evento foi cancelado |

O check-in não é status; é um dado separado (`checkedIn` na API).

## Regras

| ID | Regra |
|---|---|
| R01 | Evento tem nome, data e hora de início, local, lotação (inteiro a partir de 1) e preço em reais maior que zero. O início tem de ser futuro na criação e na edição. |
| R02 | Evento é criado como rascunho. Só o publicado e não cancelado é listado na vitrine e na API e pode ser vendido. |
| R03 | Não é possível reduzir a lotação abaixo das vagas ocupadas. Preço novo afeta só compras posteriores à mudança. |
| R04 | Cada evento tem página de gestão com URL própria: edição, publicação, cancelamento, check-in e painel. |
| R05 | Vagas ocupadas = pendentes + confirmados. Vagas disponíveis = lotação − ocupadas; zero se o evento está cancelado. |
| R06 | Uma compra = um ingresso, pela vitrine (participante) ou pela API (parceiro). Nasce pendente, ocupa vaga e é respondida sem aguardar o gateway. |
| R07 | Sem vaga, a compra é recusada: `Ingressos esgotados` na vitrine, `sold_out` na API. As ocupadas nunca superam a lotação, mesmo com compras simultâneas. |
| R08 | Aprovação do gateway confirma o ingresso; recusa o deixa recusado e devolve a vaga. |
| R09 | Todo ingresso tem código único, usado no check-in. "Meus ingressos" mostra evento, status e código de cada compra do participante. |
| R10 | O check-in é feito pelo código, na página de gestão, e responde conforme a tabela de check-in abaixo. |
| R11 | Evento publicado pode ser cancelado, sem volta: sai da vitrine e da API, não vende, não é editado nem republicado. Em até 10 segundos, confirmados viram estornados e pendentes viram cancelados. Resposta posterior do gateway não altera nenhum deles. |
| R12 | O painel da página de gestão soma vendas da vitrine e da API conforme a tabela do painel abaixo. |
| R13 | Organizador só vê e opera os próprios eventos, inclusive pelo endereço direto. Participante e visitante não entram na área de organizador. |

### Check-in (R10)

Vale a primeira situação verdadeira, nesta ordem:

| Ordem | Situação | Mensagem |
|---|---|---|
| 1 | Código inexistente ou de outro evento | `Ingresso inválido para este evento` |
| 2 | Evento cancelado | `Evento cancelado` |
| 3 | Ingresso não confirmado | `Ingresso não confirmado` |
| 4 | Ingresso com check-in já feito | `Ingresso já utilizado` |
| 5 | Nenhuma das anteriores | `Entrada liberada` |

Em evento cancelado, a mensagem `Evento cancelado` pode ocupar o lugar do campo; se o campo continuar na tela, vale a ordem acima.

### Painel (R12)

| Número | Definição |
|---|---|
| Confirmados | Ingressos confirmados, com ou sem check-in |
| Pendentes | Ingressos pendentes |
| Check-ins | Confirmados que já fizeram check-in |
| Vagas disponíveis | Conforme R05 |
| Receita | Soma do preço pago nos ingressos confirmados |
| Estornados | Ingressos estornados |

## Gateway simulado (modo padrão)

| Final do cartão | Resultado | Tempo de resposta |
|---|---|---|
| 0001 | Aprovado | 2 a 5 s |
| 0002 | Recusado | 2 a 5 s |
| 0003 | Aprovado | 30 a 40 s |
| 0004 | Recusado | 30 a 40 s |
| Outro | Recusado | 2 a 5 s |

O cartão tem 16 dígitos. Fora disso, a compra é rejeitada e nenhum ingresso é criado.

## API de parceiros (contrato fixo)

As três rotas exigem `X-Api-Key`. Cabeçalho ausente ou chave inválida: `401 {"error":"unauthorized"}`. IDs são strings.

| Rota | Sucesso | Erros |
|---|---|---|
| `GET /api/partner/events` | `200`, lista de `{id, name, startsAt, priceCents, availableSeats}` | — |
| `POST /api/partner/events/{eventId}/purchases`, corpo `{buyerEmail, cardNumber}` | `202 {ticketId, code, status: "pending"}` | Nesta ordem: `422 {"error":"invalid_request"}`, `404 {"error":"event_not_available"}`, `409 {"error":"sold_out"}` |
| `GET /api/partner/tickets/{ticketId}` | `200 {ticketId, code, eventId, status, checkedIn}` | `404 {"error":"ticket_not_found"}` |

A consulta de ingresso vale para qualquer canal de venda. Compra pela API não se liga a conta de participante, mas conta em lotação, painel, check-in e cancelamento como as da vitrine.
