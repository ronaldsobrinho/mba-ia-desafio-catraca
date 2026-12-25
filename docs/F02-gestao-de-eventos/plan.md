# Implementation Plan: Gestão de eventos

**Prerequisites:**
- F01 na `main`: contas da seed, sessão, exigência de organizador e layout das páginas
- Nenhuma variável de ambiente nova

### Stage 1: Evento

**1. Modelo de eventos** - Criar o modelo de dados e a migration de eventos, conforme a seção 6 da spec, com o evento ligado à conta do organizador.

**2. Regras do evento** - Definir na camada de domínio os estados, a validação dos campos e as conversões de preço e de data, com as mensagens da seção 1 da spec.

**3. Acesso aos dados** - Criar o repositório de eventos, com o dono no filtro das consultas e as alterações condicionadas ao estado.

**4. Casos de uso** - Implementar criar, editar, publicar, listar e buscar, com respostas distintas para evento não encontrado, cancelado e dados inválidos.

### Stage 2: Páginas da área de organizador

**5. Campos e formatação** - Extrair o campo de formulário das telas de conta para uso comum e criar a formatação de preço e de data.

**6. Lista e criação** - Substituir a página inicial da área pela lista dos eventos do organizador e entregar o formulário de criação.

**7. Página de gestão** - Entregar a página com endereço próprio, com edição e publicação, preparada para receber outras seções nas próximas features.

**8. Composição da aplicação** - Ligar repositório, serviço e rotas no ponto de entrada e no apoio dos testes de integração.
