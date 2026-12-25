# Implementation Plan: Painel do evento

**Prerequisites:**
- F02 na `main`: página de gestão com acesso só do dono
- F03 na `main`: ingressos com canal, status, preço pago e instante do check-in, e cálculo de vagas
- Nenhuma variável de ambiente nova

### Stage 1: Números

**1. Contagem dos ingressos** - Obter do banco, em uma única consulta, as contagens e a soma necessárias aos números do painel.

**2. Painel do evento** - Montar os seis números com as definições da seção 1 da spec, usando o cálculo de vagas da F03.

### Stage 2: Página de gestão

**3. Seção do painel** - Mostrar o painel em toda resposta que exibe a página de gestão, com os rótulos do brief.
