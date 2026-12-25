# Implementation Plan: Base e contas

**Prerequisites:**
- Docker, Git e Node.js LTS
- Harness do projeto: `scripts/init.sh`, `scripts/stop.sh` e `scripts/run-gates.sh`
- Nenhuma variável de ambiente nova

### Stage 1: Dados e seed

**1. Modelo de contas e sessões** - Criar o modelo de dados e a migration de contas e sessões, conforme a seção 6 da spec. É a primeira migration do projeto.

**2. Contas iniciais** - Criar a seed com as três contas documentadas, de modo que possa rodar de novo sem duplicar e sempre restaure as credenciais.

**3. Seed no ambiente** - Incluir a seed na subida do produto, depois das migrations e antes da aplicação, e oferecer um comando para rodá-la com o produto no ar.

### Stage 2: Contas e sessão

**4. Conta e papéis** - Definir a conta, os dois papéis e a normalização dos dados de cadastro na camada de domínio.

**5. Acesso aos dados** - Criar os repositórios de contas e de sessões, incluindo o sinal de e-mail duplicado.

**6. Casos de uso** - Implementar cadastro, entrada, saída e identificação da conta pela sessão, conforme as decisões da seção 3 da spec.

### Stage 3: Páginas e acesso

**7. Layout das páginas** - Criar a montagem segura de HTML e o layout comum, com navegação conforme o papel e a opção de sair em todas as páginas.

**8. Telas de conta** - Entregar cadastro, entrada e saída, com as mensagens definidas na spec e os valores mantidos quando o formulário é recusado.

**9. Sessão e controle de acesso** - Identificar quem está logado em cada requisição e criar a exigência de organizador, pronta para ser usada pelas próximas features.

**10. Área de organizador** - Entregar a página inicial da área, restrita a organizadores, com as respostas próprias para visitante e participante.

**11. Composição da aplicação** - Ligar repositórios, serviços e rotas no ponto de entrada, respeitando as camadas do projeto.

### Stage 4: Documentação

**12. Credenciais e comandos** - Registrar no README as contas da seed e incluir no AGENTS.md o comando de rodar a seed.
