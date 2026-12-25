# Implementation Plan: Cancelamento de evento

**Prerequisites:**
- F03, F04, F05, F06 e F07 na `main`
- Nenhuma variável de ambiente nova

### Stage 1: Cancelamento

**1. Transação de cancelamento** - Mudar evento e ingressos juntos, com a trava usada pela compra e a decisão por status da seção 6 da spec.

**2. Caso de uso** - Oferecer o cancelamento ao dono, com respostas distintas para rascunho, evento já cancelado e evento não encontrado.

**3. Página de gestão** - Entregar a ação de cancelar, a tela de confirmação com o aviso e a página do evento cancelado sem ações.

### Stage 2: Prova entre features

**4. Concorrência** - Escrever os testes de compra e de resposta do gateway simultâneas ao cancelamento, em rodadas repetidas.

**5. Efeito nas outras features** - Escrever o teste que percorre vitrine, "Meus ingressos", API, check-in e painel depois do cancelamento, e corrigir o que não refletir a regra.
