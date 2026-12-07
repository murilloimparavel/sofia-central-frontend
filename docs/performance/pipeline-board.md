# Desempenho do quadro de pipeline

As colunas usam `VirtualStageItems` para montar apenas os cartões próximos da área visível. O virtualizador mede a altura de cada cartão e mantém uma margem de cinco itens, definida em `pipelineTokens.ts`. A largura das colunas e a margem entre cartões também ficam nesse arquivo.

O cartão arrastado permanece montado mesmo quando sai da área visível. A coluna mantém a área de destino do arrasto e pode receber foco para rolagem pelo teclado. Os filtros continuam operando sobre todos os itens recebidos da API.

Essa mudança reduz os elementos montados no navegador; a API ainda envia todos os itens do quadro. A paginação por etapa exige uma alteração separada no contrato da API, nas contagens e nos filtros.

Ao validar alterações, conferir rolagem com alturas de cartão diferentes, troca de filtros, movimento pelo menu e por arrasto, foco por teclado e tamanhos de tela móvel e desktop.
