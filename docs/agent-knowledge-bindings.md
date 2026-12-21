# Bases de conhecimento no editor de agentes

Em **Agentes de IA**, abra um agente e acesse **Ferramentas > Bases de conhecimento**. A seção mostra as bases vinculadas. Em **Gerenciar bases vinculadas**, selecione bases ativas e use **Salvar vínculos**. O acesso é salvo separadamente das demais configurações do agente.

O editor usa `GET /agents/:id/knowledge_bases` e `PUT /agents/:id/knowledge_bases`, enviando `base_ids` e `expected_revision`. O CRM valida a conta, o agente, as permissões e a revisão. A gravação para vários agentes dispara uma atualização por agente, cada uma protegida por sua própria revisão. Se parte falhar, os sucessos são preservados e os itens pendentes permanecem para nova tentativa. Uma alteração concorrente exige recarregar os vínculos antes de salvar. O limite é de 100 bases por agente.

**Testar busca** consulta `POST /agents/:id/knowledge_bases/test_retrieval` com os vínculos salvos e exibe as evidências recuperadas. O teste não gera uma resposta com LLM. A integração do runtime e a autoridade do agente precisam estar configuradas no CRM para que o acesso funcione.
