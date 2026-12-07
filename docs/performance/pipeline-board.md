# Desempenho do quadro de pipeline

As colunas usam `VirtualStageItems` para montar apenas os cartões próximos da área visível. O virtualizador mede a altura de cada cartão e mantém uma margem de cinco itens, definida em `pipelineTokens.ts`. A largura das colunas e a margem entre cartões também ficam nesse arquivo.

O cartão arrastado permanece montado mesmo quando sai da área visível. A coluna mantém a área de destino do arrasto e pode receber foco para rolagem pelo teclado. Os filtros continuam operando sobre todos os itens recebidos da API.

Essa mudança reduz os elementos montados no navegador; a API ainda envia todos os itens do quadro. A paginação por etapa exige uma alteração separada no contrato da API, nas contagens e nos filtros.

Ao validar alterações, conferir rolagem com alturas de cartão diferentes, troca de filtros, movimento pelo menu e por arrasto, foco por teclado e tamanhos de tela móvel e desktop.

## Controles do quadro

`PipelineStageHeader` reúne o nome, as contagens e as ações de cada etapa, enquanto `PipelineSearch` concentra o campo e o botão de limpeza. O tamanho dos botões de ícone do cabeçalho fica em `pipelineTokens.ts`: 44 px em telas pequenas e 32 px a partir do breakpoint `sm`. Os controles possuem nomes acessíveis, e as seções do filtro expõem seu estado expandido. O popover limita sua altura à área visível para facilitar o uso em telas menores.

A pesquisa e as contagens continuam usando os dados carregados pelo quadro. Esta extração não altera a API nem elimina a necessidade de verificar o arrasto e a apresentação em aparelhos reais.

Na revisão em viewport de 375 × 812, os botões de ação do cartão usam área de 44 × 44 px e o movimento pelo menu foi exercitado com toque emulado. O arrasto entre etapas foi exercitado em desktop com dados fictícios e serviço simulado; isso não substitui uma conferência integrada com a API real.
