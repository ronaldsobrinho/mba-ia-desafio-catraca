# Catraca

## 1. Executive Summary — Resumo executivo

A Catraca vende ingressos para eventos pequenos, como shows em bar, workshops e meetups. O organizador cria o evento, publica, acompanha as vendas e controla a entrada. O participante compra na vitrine, e sistemas parceiros vendem os mesmos ingressos por uma API.

O valor central é a consistência entre as partes: a lotação nunca é ultrapassada, o cancelamento vale para todos os canais e o painel reflete o estado real dos ingressos. Isso vale para as vendas da vitrine e da API, inclusive quando são simultâneas.

Cada compra cria um ingresso pendente, que já ocupa vaga, e é respondida na hora. O gateway de pagamento, simulado nesta versão, responde depois e confirma ou recusa o ingresso. O código do ingresso confirmado libera a entrada na página de gestão do evento.

## 2. Problem and Opportunity — Problema e oportunidade

### O problema

**Lotação ultrapassada em picos de venda**
- Na primeira tentativa do produto, um show de 100 lugares vendeu 112 ingressos
- Compras simultâneas disputam a mesma vaga sem controle
- São 12 pessoas com ingresso pago e sem lugar

**Cancelamento que não chega às outras partes**
- Evento cancelado continuava liberando a entrada
- O pagamento pode ser respondido até 40 segundos depois da compra, inclusive após o cancelamento
- Vitrine, API, check-in e painel precisam mudar juntos

**Números de venda que não batem**
- O painel somava estorno como receita
- O preço pode mudar entre uma compra e outra do mesmo evento
- As vendas chegam por 2 canais e precisam ser somadas

### A oportunidade

- **Lotação garantida:** vitrine e API usam o mesmo motor de compra, que nunca aceita mais ingressos que a lotação (F03, F04, F05)
- **Cancelamento de ponta a ponta:** uma única ação tira o evento de venda, atualiza os ingressos em até 10 segundos e vale no check-in e no painel (F08)
- **Painel confiável:** os números saem do estado dos ingressos e do preço pago em cada um (F07)

O diferencial está nas conexões: cada dependência entre features tem um critério que comprova que ela funciona no destino.

## 3. Target Audience — Público-alvo

### Primary Users

**Visitante**
- Navega sem login
- Quer saber quais eventos estão à venda, com data, local e preço
- Precisa de conta de participante para comprar

**Participante**
- Cria a própria conta com nome, e-mail e senha
- Compra um ingresso por vez, com cartão
- Consulta status e código dos próprios ingressos

**Organizador**
- Recebe a conta pela seed, sem cadastro no produto
- Cria, edita, publica e cancela os próprios eventos
- Faz o check-in e acompanha o painel na página de gestão

**Parceiro**
- É um sistema externo, autenticado por chave
- Lista eventos, compra ingressos e consulta o status pela API
- Depende de um contrato fixo de campos, status HTTP e erros

### Behavioral Profile

- Todos aceitam recarregar a página, ou consultar de novo, para ver um status atualizado
- Todos esperam que o mesmo ingresso tenha o mesmo status em qualquer canal

## 4. Objectives — Objetivos

### Objetivos do produto

- **Garantir** que as vagas ocupadas nunca passem da lotação
- **Responder** a compra sem esperar o gateway de pagamento
- **Propagar** o cancelamento de um evento para vitrine, API, check-in e painel
- **Apresentar** no painel números iguais ao estado dos ingressos
- **Isolar** os dados de cada organizador

### Métricas de sucesso

| Objetivo | Métrica | Condição de medição |
|---|---|---|
| Garantir a lotação | Exatamente 5 compras aceitas e 25 recusadas | 30 compras simultâneas pela API em evento novo de lotação 5, em 2 rodadas |
| Responder sem esperar | 100% das compras aceitas respondem com ingresso pendente; com cartão de final 0001, confirmado em até 5 segundos | Gateway simulado no modo padrão |
| Propagar o cancelamento | 100% dos ingressos confirmados estornados e dos pendentes cancelados em até 10 segundos, sem mudança posterior | Consulta novamente 45 segundos depois da compra com cartão lento |
| Apresentar números corretos | 6 de 6 números do painel iguais ao estado dos ingressos | Evento com vendas nos 2 canais, 2 preços, check-in e estorno |
| Isolar os organizadores | 0 dados de evento de outro organizador exibidos | Lista de eventos e endereço direto da página de gestão |

## 5. User Stories — Histórias de usuário

### F01. Base e contas
- Como visitante, quero criar minha conta com nome, e-mail e senha para poder comprar ingressos
- Como participante, quero entrar e sair da minha conta para proteger meus dados
- Como organizador, quero entrar com a conta da seed para acessar a área de organizador
- Como sistema, quero impedir que participante e visitante acessem a área de organizador
- Como sistema, quero subir com um comando e já ter as contas da seed carregadas

### F02. Gestão de eventos
- Como organizador, quero criar um evento em rascunho para revisá-lo antes de vender
- Como organizador, quero editar os dados do evento para corrigir ou ajustar a oferta
- Como organizador, quero publicar o evento para que ele possa ser vendido
- Como organizador, quero uma página de gestão com endereço próprio para operar cada evento
- Como organizador, quero que nenhum outro organizador veja os meus eventos

### F03. Motor de compra e pagamento
- Como sistema, quero reservar a vaga ao criar o ingresso pendente para não vender acima da lotação
- Como sistema, quero responder a compra antes do gateway para não prender o comprador
- Como sistema, quero aplicar a resposta do gateway ao ingresso para confirmar a venda ou liberar a vaga
- Como sistema, quero gerar um código único por ingresso para identificá-lo na entrada

### F04. Vitrine e Meus ingressos
- Como visitante, quero ver os eventos à venda para escolher um
- Como participante, quero comprar um ingresso informando o cartão
- Como participante, quero ver `Ingressos esgotados` quando não houver vaga
- Como participante, quero ver evento, status e código dos meus ingressos para usar na entrada

### F05. API de parceiros
- Como parceiro, quero listar os eventos à venda com preço e vagas disponíveis para oferecê-los
- Como parceiro, quero comprar um ingresso para o meu cliente
- Como parceiro, quero consultar um ingresso para saber se foi confirmado
- Como parceiro, quero erros previsíveis para tratá-los no meu sistema

### F06. Check-in
- Como organizador, quero informar o código do ingresso e saber na hora se a entrada está liberada
- Como organizador, quero saber o motivo quando a entrada não é liberada
- Como organizador, quero que o mesmo ingresso não libere duas entradas

### F07. Painel do evento
- Como organizador, quero ver confirmados, pendentes, check-ins e vagas disponíveis para acompanhar o evento
- Como organizador, quero ver a receita calculada com o preço pago em cada compra
- Como organizador, quero ver os estornados separados da receita

### F08. Cancelamento de evento
- Como organizador, quero cancelar um evento publicado para encerrar a venda e estornar os ingressos
- Como organizador, quero que nenhum ingresso de evento cancelado libere a entrada
- Como sistema, quero ignorar a resposta do gateway que chegar depois do cancelamento

## 6. Functionalities — Funcionalidades

As regras citadas como R01 a R13 estão definidas em `docs/brief.md`.

### F01. Base e contas

**Consumes:**
- nada

**Provides:**
- Conta e sessão com papel, de participante ou de organizador (used by F02, F04)
- Controle de acesso à área de organizador (used by F02)
- Contas da seed: 2 organizadores e 1 participante (used by F02, F04)

**Capabilities:**
- 2 tipos de conta: participante, que se cadastra pelo produto, e organizador, que vem só da seed
- Cadastro com 3 campos obrigatórios: nome, e-mail em formato válido e senha; cada e-mail identifica uma única conta
- Seed com 2 organizadores (A e B) e 1 participante, que pode rodar de novo sem erro e sem duplicar contas
- 3 comandos de ambiente: subir (com a seed carregada), derrubar tudo que a subida iniciou e rodar os gates com testes automatizados
- Nenhuma chave de pagamento é necessária para subir ou vender
- Área de organizador restrita a contas de organizador

**Experience:**
1. O visitante abre o cadastro, preenche nome, e-mail e senha e envia
2. Com dados válidos, a conta é criada e ele já fica como participante logado
3. Para entrar depois, informa e-mail e senha; para sair, usa a opção de sair, presente em todas as páginas
4. O organizador usa a mesma tela de entrada e chega à área de organizador
5. Visitante que abre a área de organizador vai para a tela de entrada; participante recebe a mensagem de acesso não permitido

**Error Handling:**
- Campo vazio ou e-mail mal formado: o cadastro é recusado, com a indicação do campo
- E-mail já cadastrado: `Este e-mail já está cadastrado`
- E-mail ou senha errados: `E-mail ou senha incorretos`, sem indicar qual dos dois
- Participante na área de organizador: `Acesso não permitido`, sem nenhum dado de evento

### F02. Gestão de eventos

**Consumes:**
- F01: conta e sessão com papel de organizador, controle de acesso à área de organizador e contas da seed

**Provides:**
- Evento com identificador, nome, data e hora de início, local, lotação, preço e estado (rascunho, publicado ou cancelado) (used by F03, F04, F05)
- Página de gestão do evento, com endereço próprio e acesso só do organizador dono (used by F06, F07)

**Capabilities:**
- Campos obrigatórios: nome, data e hora de início, local, lotação (inteiro, mínimo 1) e preço (em reais, maior que zero, com até 2 casas decimais)
- Início no futuro, conferido pelo relógio do servidor ao criar e ao editar
- 3 estados: rascunho (inicial), publicado e cancelado. Esta feature entrega a passagem de rascunho para publicado; a ação de cancelar é da F08
- Rascunho e publicado podem ser editados; cancelado, não. Evento publicado não volta a rascunho
- Preço guardado em centavos e exibido no formato `R$ 1.234,56`
- Página de gestão em `/organizador/eventos/{id}`

**Experience:**
1. O organizador vê a lista dos próprios eventos, com nome, data e estado
2. Cria um evento pelo formulário; ao salvar, ele nasce como rascunho e a página de gestão abre
3. Na página de gestão, edita os campos e salva, ou publica o rascunho
4. Depois de publicado, a ação de publicar deixa de aparecer
5. Ao recusar um formulário, a tela mantém os valores digitados e indica o campo com erro

**Error Handling:**
- Início no passado: `A data de início precisa estar no futuro`; nada é gravado
- Lotação menor que 1 ou não inteira: `A lotação precisa ser um número inteiro a partir de 1`
- Preço zero ou negativo: `O preço precisa ser maior que zero`
- Evento de outro organizador ou inexistente: `Evento não encontrado`, sem nome, números ou ingressos

### F03. Motor de compra e pagamento

**Consumes:**
- F02: evento com identificador, lotação, preço e estado

**Provides:**
- Operação de compra de um ingresso, com resultado aceito, evento indisponível, esgotado ou cartão inválido (used by F04, F05)
- Vagas ocupadas e vagas disponíveis do evento (used by F04, F05, F07)
- Ingresso com identificador, evento, canal de venda, comprador, código, status, preço pago e indicação de check-in (used by F04, F05, F06, F07, F08)
- Aplicação da resposta do gateway somente a ingresso pendente (used by F08)

**Capabilities:**
- 1 ingresso por compra; o mesmo participante pode comprar mais de um ingresso do evento, em compras separadas
- 5 status: pendente (`pending`), confirmado (`confirmed`), recusado (`declined`), cancelado (`cancelled`) e estornado (`refunded`); o check-in é uma informação à parte
- Vagas ocupadas = pendentes + confirmados; vagas disponíveis = lotação − ocupadas, ou zero em evento cancelado
- Compras simultâneas do mesmo evento, vindas dos 2 canais, nunca ultrapassam a lotação
- A redução de lotação concorre com as compras sob a mesma garantia
- O preço vigente é copiado para o ingresso no momento da compra
- Código único por ingresso, com 8 caracteres de A a Z e 0 a 9
- Cartão com exatamente 16 dígitos; fora disso, nenhum ingresso é criado
- Resposta do gateway simulado pelo final do cartão, com o tempo contado da compra até a mudança de status:

| Final | Resultado | Tempo |
|---|---|---|
| 0001 | Aprovado | 2 a 5 segundos |
| 0002 | Recusado | 2 a 5 segundos |
| 0003 | Aprovado | 30 a 40 segundos |
| 0004 | Recusado | 30 a 40 segundos |
| Outro | Recusado | 2 a 5 segundos |

- O tempo de resposta só pode ser encurtado no ambiente de testes; o modo padrão segue a tabela

**Experience:**
1. O canal de venda pede a compra com evento, comprador e cartão
2. O motor confere o cartão, a disponibilidade do evento e a vaga, nesta ordem
3. Com vaga, grava o ingresso pendente e responde imediatamente com identificador, código e status
4. Quando o gateway responde, o ingresso passa a confirmado, ou passa a recusado e a vaga volta a ficar disponível
5. O novo status aparece na próxima consulta ou ao recarregar a página

**Error Handling:**
- Cartão sem 16 dígitos: compra rejeitada, sem criar ingresso
- Evento inexistente, em rascunho ou cancelado: evento indisponível, sem criar ingresso
- Sem vaga: esgotado, sem criar ingresso
- Produto reiniciado com pagamento pendente: a resposta é aplicada depois que ele volta
- Resposta do gateway para ingresso que não está mais pendente: descartada, sem mudar o status

### F04. Vitrine e Meus ingressos

**Consumes:**
- F01: conta e sessão com papel de participante e contas da seed
- F02: evento com identificador, nome, data e hora de início, local, preço e estado
- F03: operação de compra de um ingresso, vagas disponíveis, ingresso com evento, comprador, código e status

**Provides:**
- Vitrine com os eventos à venda e lista Meus ingressos com o status de cada um (used by F08)

**Capabilities:**
- A vitrine é pública e lista só eventos publicados e não cancelados, inclusive os esgotados
- Cada evento mostra nome, data e hora, local e preço
- A compra exige login de participante e o número do cartão
- "Meus ingressos" mostra evento, status e código de cada compra do participante logado, e só dele

**Experience:**
1. O visitante abre a vitrine e escolhe um evento
2. Sem login, a opção de comprar leva à tela de entrada
3. O participante informa o cartão e confirma a compra
4. A compra aceita leva a "Meus ingressos", onde o ingresso aparece como pendente
5. Ao recarregar depois da resposta do gateway, o status aparece como confirmado ou recusado
6. Sem vaga, `Ingressos esgotados` aparece no lugar da compra

**Error Handling:**
- Vaga ocupada entre abrir a página e comprar: `Ingressos esgotados`, sem criar ingresso
- Cartão sem 16 dígitos: `O número do cartão precisa ter 16 dígitos`, sem criar ingresso
- Evento que deixou de estar à venda antes da compra: `Evento indisponível`, sem criar ingresso

### F05. API de parceiros

**Consumes:**
- F02: evento com identificador, nome, data e hora de início, preço e estado
- F03: operação de compra de um ingresso, vagas disponíveis, ingresso com identificador, evento, código, status e indicação de check-in

**Provides:**
- Listagem de eventos, compra e consulta de ingresso pela API (used by F08)

**Capabilities:**
- 3 rotas, todas com o cabeçalho `X-Api-Key`:

| Rota | Sucesso | Campos da resposta |
|---|---|---|
| `GET /api/partner/events` | 200 | lista de `id`, `name`, `startsAt`, `priceCents`, `availableSeats` |
| `POST /api/partner/events/{eventId}/purchases` | 202 | `ticketId`, `code`, `status` |
| `GET /api/partner/tickets/{ticketId}` | 200 | `ticketId`, `code`, `eventId`, `status`, `checkedIn` |

- Identificadores são strings; `startsAt` segue ISO 8601 com fuso; `priceCents` e `availableSeats` são inteiros
- O corpo da compra tem `buyerEmail` e `cardNumber`, ambos obrigatórios
- A compra não se liga a conta de participante
- A consulta vale para ingressos dos 2 canais
- 1 chave de parceiro fixa, documentada no README

**Experience:**
1. O parceiro envia a chave em toda chamada
2. Lista os eventos à venda e escolhe um
3. Compra e recebe a resposta com o ingresso pendente, sem esperar o gateway
4. Consulta o ingresso até o status mudar

**Error Handling:**
- Sem chave ou com chave inválida, em qualquer rota: 401 com `{"error":"unauthorized"}`, antes de qualquer outra verificação
- Campo faltando, e-mail mal formado ou cartão sem 16 dígitos: 422 com `{"error":"invalid_request"}`
- Evento inexistente, em rascunho ou cancelado: 404 com `{"error":"event_not_available"}`
- Sem vaga: 409 com `{"error":"sold_out"}`
- Ingresso inexistente: 404 com `{"error":"ticket_not_found"}`

Na compra, os erros são verificados na ordem 401, 422, 404 e 409.

### F06. Check-in

**Consumes:**
- F02: página de gestão do evento, com acesso só do organizador dono
- F03: ingresso com evento, código, status e indicação de check-in

**Provides:**
- Check-in por código na página de gestão, com a mensagem de cada situação (used by F08)

**Capabilities:**
- 5 situações, avaliadas em ordem; a primeira verdadeira define a mensagem:

| Ordem | Situação | Mensagem |
|---|---|---|
| 1 | O código não existe ou é de outro evento | `Ingresso inválido para este evento` |
| 2 | O evento está cancelado | `Evento cancelado` |
| 3 | O ingresso não está confirmado | `Ingresso não confirmado` |
| 4 | O ingresso já passou pelo check-in | `Ingresso já utilizado` |
| 5 | Nenhuma das anteriores | `Entrada liberada` |

- O campo de check-in continua disponível em evento cancelado, e vale a mesma lista
- Só `Entrada liberada` registra o check-in, uma única vez por ingresso
- O check-in não muda o status do ingresso

**Experience:**
1. O organizador abre a página de gestão do evento
2. Digita o código do ingresso e confirma
3. A mensagem da situação aparece na mesma página
4. O campo fica pronto para o próximo código

**Error Handling:**
- Dois check-ins simultâneos do mesmo código: um resulta em `Entrada liberada` e o outro em `Ingresso já utilizado`
- Tentativa em evento de outro organizador: `Evento não encontrado`, sem registrar check-in
- Código vazio: o envio é recusado e nada é registrado

### F07. Painel do evento

**Consumes:**
- F02: página de gestão do evento, com acesso só do organizador dono
- F03: vagas disponíveis, ingresso com canal de venda, status, preço pago e indicação de check-in

**Provides:**
- Painel do evento com os 6 números calculados do estado dos ingressos (used by F08)

**Capabilities:**
- 6 números, somando as vendas da vitrine e da API:

| Número | Definição |
|---|---|
| Confirmados | Ingressos confirmados, inclusive os que já passaram pelo check-in |
| Pendentes | Ingressos pendentes |
| Check-ins | Ingressos confirmados que já passaram pelo check-in |
| Vagas disponíveis | Lotação − (pendentes + confirmados); zero em evento cancelado |
| Receita | Soma do preço pago nos ingressos confirmados |
| Estornados | Ingressos estornados |

- Receita exibida no formato `R$ 350,00`
- Os números refletem o estado dos ingressos no momento em que a página é carregada

**Experience:**
1. O organizador abre a página de gestão e vê os 6 números com seus rótulos
2. Evento sem vendas mostra zero em todos, exceto em Vagas disponíveis, que mostra a lotação
3. Ao recarregar a página, os números são recalculados

### F08. Cancelamento de evento

**Consumes:**
- F03: ingresso com evento, código e status; aplicação da resposta do gateway somente a ingresso pendente
- F04: vitrine com os eventos à venda e lista Meus ingressos com o status de cada um
- F05: listagem de eventos, compra e consulta de ingresso pela API
- F06: check-in por código na página de gestão
- F07: painel do evento com os 6 números

**Provides:**
- nada

**Capabilities:**
- Só evento publicado pode ser cancelado, e só pelo organizador dono
- O cancelamento é irreversível: o evento não vende, não é editado e não é republicado
- Em até 10 segundos, todo ingresso confirmado passa a estornado e todo pendente passa a cancelado
- Ingressos recusados continuam recusados
- Resposta do gateway posterior ao cancelamento, de até 40 segundos depois da compra, não muda nenhum status

**Experience:**
1. Na página de gestão de um evento publicado, o organizador escolhe cancelar
2. A tela avisa que a ação não pode ser desfeita e pede confirmação
3. Confirmado, a página mostra o evento como cancelado, sem as ações de editar, publicar e cancelar
4. O evento sai da vitrine e da listagem da API
5. O painel passa a mostrar os estornados, com receita e vagas disponíveis zeradas

**Error Handling:**
- Cancelar rascunho ou evento já cancelado: a ação não é oferecida e, se for tentada diretamente, é recusada sem mudar nada
- Editar ou publicar evento cancelado por uma página aberta antes: recusado, sem gravar nada
- Compra simultânea ao cancelamento: ou é recusada como evento indisponível, ou o ingresso criado termina cancelado ou estornado
- Aprovação do gateway simultânea ao cancelamento: o ingresso termina estornado ou cancelado, nunca confirmado

## 7. Out of Scope — Fora de escopo

**Infraestrutura**
- Deploy e qualquer ambiente além do local

**Pagamento e comunicação**
- Gateway de pagamento real
- E-mail e notificações

**Compra e ingresso**
- Mais de um ingresso por compra
- Mapa de assentos
- Cancelamento ou transferência de ingresso pelo participante

**Contas e eventos**
- Cadastro de organizador pelo produto
- Retorno de evento publicado a rascunho

**Interface**
- App mobile
- Critérios de qualidade visual
- Atualização em tempo real: recarregar a página basta
- Escolha de fuso horário pelo usuário

## 8. Dependency Graph — Grafo de dependências

| # | Feature | Priority | Dependencies |
|---|---------|----------|--------------|
| F01 | Base e contas | 1 | None |
| F02 | Gestão de eventos | 1 | F01 |
| F03 | Motor de compra e pagamento | 1 | F02 |
| F04 | Vitrine e Meus ingressos | 1 | F01, F02, F03 |
| F05 | API de parceiros | 1 | F02, F03 |
| F06 | Check-in | 1 | F02, F03 |
| F07 | Painel do evento | 1 | F02, F03 |
| F08 | Cancelamento de evento | 1 | F03, F04, F05, F06, F07 |

A tabela lista as dependências diretas. As indiretas valem por transitividade: F08, por exemplo, alcança F01 e F02 por meio de F03.

### Foundation Features
These features set up shared project infrastructure. In a greenfield project they must be implemented sequentially before or alongside any feature that depends on them:
- **F01 Base e contas** — estrutura da aplicação, banco de dados, layout e rotas, sessão e controle de acesso, seed

### Execution Waves
Features within the same wave can be built in parallel. A wave starts only after every feature in earlier waves is complete.

**Note:** Foundation features (see "Foundation Features" above) cannot run in parallel in a greenfield project even if they appear together in a wave — they share scaffolding files and must be implemented sequentially until the base is in place.

- **Wave 1**: F01
- **Wave 2**: F02
- **Wave 3**: F03
- **Wave 4**: F04, F05, F06, F07
- **Wave 5**: F08

### Priority levels
- **1** = Essential — product does not work without it
- **2** = Important — significant value addition
- **3** = Desirable — incremental improvement

```mermaid
graph TD
  F01[Base e contas] --> F02[Eventos]
  F02 --> F03[Compra]
  F01 --> F04[Vitrine]
  F02 --> F04
  F03 --> F04
  F02 --> F05[API]
  F03 --> F05
  F02 --> F06[Check-in]
  F03 --> F06
  F02 --> F07[Painel]
  F03 --> F07
  F03 --> F08[Cancelamento]
  F04 --> F08
  F05 --> F08
  F06 --> F08
  F07 --> F08
```

## 9. Acceptance Criteria — Critérios de aceite

### F01. Base e contas
- [ ] Em um clone limpo, o comando de subida deixa o produto acessível, com a seed carregada, sem nenhum outro passo e sem chave de pagamento
- [ ] O comando de derrubar encerra tudo que a subida iniciou: nenhuma porta do produto responde e nenhum container do projeto continua rodando
- [ ] Depois de derrubar, subir de novo funciona sem erro e as credenciais da seed continuam válidas
- [ ] O comando de gates roda testes automatizados e termina com sucesso
- [ ] Rodar a seed duas vezes mantém exatamente 2 organizadores e 1 participante da seed, sem erro
- [ ] Um visitante cria conta com nome, e-mail e senha, fica logado como participante, sai e entra de novo
- [ ] Cadastro com campo vazio, e-mail mal formado ou e-mail já cadastrado é recusado e não cria conta
- [ ] Entrada com senha errada é recusada com `E-mail ou senha incorretos`
- [ ] O cadastro do produto não oferece nem permite criar conta de organizador
- [ ] Participante e visitante não acessam a área de organizador; o organizador da seed acessa (R13)

### F02. Gestão de eventos
- [ ] Evento criado com nome, início futuro, local, lotação e preço válidos é gravado como rascunho (R01, R02)
- [ ] Criar ou editar evento com início no passado é rejeitado e nada é gravado (R01)
- [ ] Evento sem nome ou sem local, com lotação 0 ou não inteira, ou com preço zero ou negativo é rejeitado (R01)
- [ ] O organizador publica um rascunho e o evento passa a publicado (R02)
- [ ] Cada evento tem página de gestão com endereço próprio, em que o dono edita e publica (R04)
- [ ] A lista de eventos de um organizador não mostra eventos de outro (R13)
- [ ] O endereço da página de gestão, aberto por outro organizador, por participante ou por visitante, não exibe nome, números nem ingressos do evento (R13)

### F03. Motor de compra e pagamento
- [ ] Uma compra cria exatamente um ingresso pendente, com código único de 8 caracteres, e responde antes do gateway (R06, R09)
- [ ] Ingresso pendente ocupa vaga; as vagas disponíveis são a lotação menos pendentes e confirmados (R05, R06)
- [ ] Cartão de final 0001 deixa o ingresso confirmado entre 2 e 5 segundos depois da compra (R08)
- [ ] Cartão de final 0002, ou de qualquer final fora da tabela, deixa o ingresso recusado entre 2 e 5 segundos e libera a vaga (R08)
- [ ] Cartões de final 0003 e 0004 respondem entre 30 e 40 segundos, com aprovação e recusa respectivamente (R08)
- [ ] Cartão sem exatamente 16 dígitos é rejeitado e nenhum ingresso é criado
- [ ] Compra em evento sem vaga é recusada como esgotada e nenhum ingresso é criado (R07)
- [ ] 30 compras simultâneas em evento novo de lotação 5 resultam em exatamente 5 ingressos aceitos e 25 recusas, em rodadas repetidas (R07)
- [ ] Resposta do gateway para ingresso que não está pendente não muda o status dele
- [ ] Pagamento pendente quando o produto é reiniciado recebe a resposta depois que ele volta (R08)

### F04. Vitrine e Meus ingressos
- [ ] A vitrine abre sem login e mostra nome, data e hora, local e preço de cada evento à venda
- [ ] Visitante que tenta comprar é levado à tela de entrada e nenhum ingresso é criado (R06)
- [ ] Evento sem vaga continua na vitrine e exibe `Ingressos esgotados` no lugar da compra (R07)
- [ ] Compra enviada depois que a última vaga foi ocupada responde `Ingressos esgotados` (R07)
- [ ] Cartão sem 16 dígitos é recusado com mensagem e não aparece ingresso em "Meus ingressos"
- [ ] "Meus ingressos" mostra evento, status e código de cada ingresso do participante e nenhum ingresso de outro (R09)

### F05. API de parceiros
- [ ] `GET /api/partner/events` responde 200 com os campos `id`, `name`, `startsAt`, `priceCents` e `availableSeats` em cada evento
- [ ] Compra válida responde 202 com `ticketId`, `code` e `status` igual a `pending` (R06)
- [ ] `GET /api/partner/tickets/{ticketId}` responde 200 com `ticketId`, `code`, `eventId`, `status` e `checkedIn`
- [ ] Sem `X-Api-Key` ou com chave inválida, as 3 rotas respondem 401 com `{"error":"unauthorized"}`
- [ ] Campo faltando, e-mail mal formado ou cartão sem 16 dígitos responde 422 com `{"error":"invalid_request"}`, mesmo quando o evento não existe
- [ ] Compra em evento inexistente ou em rascunho responde 404 com `{"error":"event_not_available"}` (R02)
- [ ] Compra sem vaga responde 409 com `{"error":"sold_out"}` (R07)
- [ ] Consulta de ingresso inexistente responde 404 com `{"error":"ticket_not_found"}`

### F06. Check-in
- [ ] Código inexistente ou de ingresso de outro evento resulta em `Ingresso inválido para este evento` (R10)
- [ ] Ingresso pendente ou recusado resulta em `Ingresso não confirmado` (R10)
- [ ] Ingresso confirmado resulta em `Entrada liberada` na primeira vez e em `Ingresso já utilizado` na segunda (R10)
- [ ] Com o evento no estado cancelado, um código do evento resulta em `Evento cancelado` e um código inexistente resulta em `Ingresso inválido para este evento` (R10)
- [ ] Dois check-ins simultâneos do mesmo código liberam exatamente uma entrada (R10)
- [ ] Depois do check-in, o ingresso continua confirmado e passa a ter a indicação de check-in

### F07. Painel do evento
- [ ] O painel mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados com esses rótulos (R12)
- [ ] Evento publicado sem vendas, de lotação 5, mostra Vagas disponíveis 5, Receita R$ 0,00 e zero nos demais números (R12)
- [ ] Ingresso confirmado com check-in conta em Confirmados e em Check-ins (R12)
- [ ] Ingressos pendentes, recusados, cancelados e estornados não entram na Receita (R12)
- [ ] O painel de um evento não é exibido a outro organizador, a participante nem a visitante (R13)

### F08. Cancelamento de evento
- [ ] O organizador dono cancela um evento publicado depois de confirmar o aviso de que a ação não pode ser desfeita (R04, R11)
- [ ] Evento em rascunho não pode ser cancelado (R11)
- [ ] Evento cancelado não pode ser editado nem republicado, nem por uma página de gestão aberta antes do cancelamento (R11)
- [ ] Um organizador não consegue cancelar evento de outro (R13)
- [ ] Ingresso recusado antes do cancelamento continua recusado (R11)

### Cross-Feature Integration
- [ ] **F02 ← F01:** O organizador A da seed entra com a própria conta, cria um evento e o vê na sua lista; o organizador B da seed não vê esse evento na lista nem pelo endereço direto (R13)
- [ ] **F03 ← F02:** Evento criado e publicado pela página de gestão aceita compra com a lotação e o preço informados; o mesmo evento, ainda em rascunho, recusa a compra (R02, R06)
- [ ] **F03 ← F02:** Na página de gestão de um evento com 2 vagas ocupadas, reduzir a lotação para 1 é rejeitado e aumentá-la para 3 é aceito, liberando 1 vaga para compra (R03, R05)
- [ ] **F03 ← F02:** Depois de mudar o preço na página de gestão, a compra nova guarda o preço novo e o ingresso anterior mantém o preço antigo (R03)
- [ ] **F04 ← F01:** Uma conta de participante criada pela interface compra na vitrine e vê o ingresso em "Meus ingressos"; outra conta de participante não vê esse ingresso (R06, R09)
- [ ] **F04 ← F02:** Evento em rascunho não aparece na vitrine; depois de publicado na página de gestão, aparece com o nome, a data, o local e o preço informados (R02)
- [ ] **F04 ← F03:** Compra na vitrine com cartão de final 0001 aparece em "Meus ingressos" como pendente e, em até 5 segundos, recarregando a página, como confirmado, com evento e código (R06, R08, R09)
- [ ] **F04 ← F03:** Em evento de lotação 1, a compra pendente com cartão de final 0004 faz a vitrine exibir `Ingressos esgotados`; depois da recusa, a vitrine volta a oferecer a compra (R05, R07, R08)
- [ ] **F05 ← F02:** Evento em rascunho não aparece na listagem da API; depois de publicado com lotação 2 e preço R$ 100,00, aparece com `availableSeats` 2 e `priceCents` 10000 (R02)
- [ ] **F05 ← F03:** Compra pela API reduz `availableSeats` em 1 enquanto está pendente; com cartão de final 0004, até 45 segundos depois a consulta mostra `declined` e a vaga volta à listagem (R05, R08)
- [ ] **F05 ← F03:** Em 2 rodadas, cada uma em evento novo de lotação 5, 30 compras simultâneas pela API resultam em exatamente 5 respostas 202 e 25 respostas 409 (R07)
- [ ] **F06 ← F02:** O campo de check-in funciona na página de gestão para o organizador dono; outro organizador, com o endereço direto, não consegue fazer check-in (R04, R13)
- [ ] **F06 ← F03:** O código gerado em uma compra resulta em `Ingresso não confirmado` enquanto está pendente e em `Entrada liberada` depois que o gateway aprova (R08, R09, R10)
- [ ] **F07 ← F02:** O painel aparece na página de gestão do evento e, depois que a lotação é aumentada nela, Vagas disponíveis aumenta na mesma quantidade (R04, R12)
- [ ] **F07 ← F03:** Com 2 ingressos confirmados comprados a R$ 100,00 e 1 comprado a R$ 150,00, dos canais vitrine e API, em evento de lotação 3, o painel mostra Confirmados 3, Pendentes 0, Vagas disponíveis 0 e Receita R$ 350,00 (R03, R12)
- [ ] **F08 ← F03:** Em até 10 segundos depois do cancelamento, o ingresso confirmado passa a estornado e o pendente, comprado com cartão de final 0003, passa a cancelado; 45 segundos depois da compra, ambos continuam assim (R11)
- [ ] **F08 ← F04:** O evento cancelado sai da vitrine, e "Meus ingressos" mostra como estornado o ingresso que estava confirmado (R11)
- [ ] **F08 ← F05:** O evento cancelado sai da listagem da API, a compra dele responde 404 com `{"error":"event_not_available"}` e a consulta dos ingressos mostra `refunded` e `cancelled` (R11)
- [ ] **F08 ← F06:** Depois do cancelamento, o código de um ingresso que estava confirmado resulta em `Evento cancelado` no check-in (R10, R11)
- [ ] **F08 ← F07:** Depois do cancelamento de um evento com 1 ingresso confirmado comprado na vitrine, 1 confirmado comprado pela API e 1 pendente, o painel mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00 e Estornados 2 (R05, R11, R12)
