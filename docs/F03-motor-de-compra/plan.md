# Implementation Plan: Motor de compra e pagamento

**Prerequisites:**
- F02 na `main`: eventos com lotação, preço e estado, e página de gestão
- Nenhuma variável de ambiente nova

### Stage 1: Compra

**1. Modelo de ingressos e pagamentos** - Criar o modelo de dados e a migration, conforme a seção 6 da spec.

**2. Regras do ingresso e do gateway** - Definir na camada de domínio os status, o cálculo de vagas, o código, o formato do cartão e o gateway simulado com a sua tabela de tempos.

**3. Compra com garantia de lotação** - Implementar a transação com a trava do evento e a operação de compra comum aos dois canais, na ordem de verificação da spec.

**4. Eventos à venda** - Oferecer a consulta dos eventos publicados com as vagas disponíveis de cada um.

**5. Prova de concorrência** - Escrever o teste das 30 compras simultâneas contra o Postgres real, em rodadas repetidas e com evento novo em cada uma.

### Stage 2: Resposta do gateway

**6. Aplicação da resposta** - Aplicar as respostas vencidas, uma por transação, somente a ingresso pendente.

**7. Worker** - Criar o ciclo que aplica as respostas enquanto o produto está no ar, iniciado e parado junto com a aplicação.

### Stage 3: Lotação na edição

**8. Edição com a mesma trava** - Fazer a edição do evento disputar a trava da compra e recusar lotação menor que as vagas ocupadas, com a mensagem junto ao campo.
