# Bases de conhecimento: preparação de publicação

## Implementado no frontend

- Listagem, criação e edição de bases pela API do CRM, com rota por ID e controle de versão na edição.
- Cadastro de informações e teste de recuperação delimitados à base selecionada.
- Ações de publicação restritas às permissões e aos recursos informados pelo CRM.
- Consulta e configuração de vínculos de agentes por base, com preservação dos demais vínculos e controle de revisão.

## Limites e verificações antes da publicação

- Os testes automatizados do frontend simulam a API. Validar em ambiente integrado com autenticação real: listagem, criação, edição concorrente, permissão negada, isolamento entre contas, criação de rascunhos e recuperação.
- O backend preparado localmente permite publicação em bases ativas. A consulta do agente raiz pelo processador está atrás de uma flag e ainda exige validação ponta a ponta e revisão contra replay.
- Upload e processamento de PDF/DOCX e Google Planilhas não estão conectados por esta alteração. O vínculo foi testado com Auth real e Core simulado; ainda não há validação do fluxo completo com todos os serviços reais.
- Validar proteção de alterações não salvas em navegação interna, histórico e edição de informações. A proteção implementada cobre fechamento do formulário da base e recarregamento da página com alterações na base.
- Revisar o diff e os avisos do build, alinhar a versão do CRM e do frontend e definir procedimento de rollback. Não aplicar a migration local duplicada de 20261208110000; verificar o estado real das migrations no ambiente de destino.
- Nenhum deploy, push ou alteração de dados de produção foi realizado.
