# Implementation Plan: Vitrine e Meus ingressos

**Prerequisites:**
- F03 na `main`: operação de compra, eventos à venda com as vagas e worker do gateway
- Nenhuma variável de ambiente nova

### Stage 1: Vitrine e compra

**1. Vitrine** - Substituir a página inicial pela lista dos eventos à venda, com a opção de comprar ou o aviso de esgotado.

**2. Exigência de participante** - Criar o controle de acesso de participante, no mesmo formato do de organizador.

**3. Compra** - Entregar a tela de compra e o envio, com as respostas da seção 1 da spec para cada recusa.

### Stage 2: Meus ingressos

**4. Ingressos da conta** - Criar a consulta dos ingressos do participante, com os dados do evento.

**5. Página e navegação** - Entregar a página "Meus ingressos" e o link dela para o participante logado.
