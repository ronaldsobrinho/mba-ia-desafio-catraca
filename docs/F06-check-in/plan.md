# Implementation Plan: Check-in

**Prerequisites:**
- F02 na `main`: página de gestão com acesso só do dono
- F03 na `main`: ingresso com código, status e instante do check-in
- Nenhuma variável de ambiente nova

### Stage 1: Operação de check-in

**1. Situações** - Definir no domínio a avaliação das cinco situações, na ordem da R10.

**2. Registro único** - Implementar a operação que avalia o código e registra a entrada uma única vez, mesmo com envios simultâneos.

### Stage 2: Página de gestão

**3. Campo de check-in** - Acrescentar a seção de check-in à página de gestão e a rota que responde com a mensagem na mesma página.

**4. Acesso** - Garantir que só o dono faça check-in, com as mesmas respostas da página de gestão para os outros perfis.
