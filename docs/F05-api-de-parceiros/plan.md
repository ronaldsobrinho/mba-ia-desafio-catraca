# Implementation Plan: API de parceiros

**Prerequisites:**
- F03 na `main`: operação de compra, eventos à venda com as vagas e worker do gateway

**Variáveis de ambiente:**
- `PARTNER_API_KEY` - Chave de parceiro; opcional, com valor padrão

### Stage 1: Acesso e listagem

**1. Chave de parceiro** - Definir a chave na configuração e a conferência do cabeçalho, antes da leitura do corpo.

**2. Listagem de eventos** - Montar a API na aplicação, separada das páginas, e entregar a listagem com os campos do contrato.

### Stage 2: Compra e consulta

**3. Compra** - Entregar a compra com os erros na ordem do contrato, usando a operação da F03.

**4. Consulta de ingresso** - Entregar a consulta por identificador, para os dois canais.

**5. Documentação** - Registrar no README o endereço da API e a chave de parceiro.
