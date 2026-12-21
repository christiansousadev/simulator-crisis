# Relatório de validação · <ID> · <nome da entrega>

Modelo para copiar em `audits/reports/implementacoes/<ID>/README.md`. Apague esta instrução e substitua os marcadores. Recalcule os links relativos a partir da pasta de destino. Vincule a especificação, o roteiro, os dois guias e a galeria. Uma entrega sem resultados permanece em validação.

## Identificação e escopo

| Campo | Preencher |
| --- | --- |
| Data, responsável e situação | <data real, autor e situação> |
| Base e revisão avaliada | <branch, revisão e alterações locais relevantes> |
| Ambiente | <OS, hardware quando aplicável, Python, Node, navegador, banco e perfil de teste> |
| Alterações | <arquivos e efeito no jogo> |
| Compatibilidade | <saves, migração, API, eventos, clássico e hospedagem> |
| Fora do escopo | <itens que ainda não foram implementados ou verificados> |

## Critérios de aceite

| Critério da ficha | Teste ou passos reproduzíveis | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| <regra, limite ou fluxo> | <arquivo, caso e semente> | <valor> | <valor real> | <aprovado, falhou, pendente ou não aplicável com motivo> |

### Balanceamento

| Nível | Semente e versão | Estratégia | Metas e valores brutos | Duração, resultado e observações |
| --- | --- | --- | --- | --- |
| <nível> | <semente> | <decisões por tick> | <SLA, CSAT, caixa ou outra meta> | <resultado> |

Incluir vitória, derrota e condição de fronteira. Documentar a conta de pelo menos um indicador. Separar testes com relógio controlado da partida observada no navegador.

## Execuções

| Pasta de trabalho e comando | Ambiente | Aprovados, falhas, ignorados e cobertura | Conclusão |
| --- | --- | --- | --- |
| <comando reproduzível, sem segredos> | <local, CI ou homologação> | <saída conferida> | <resultado e ressalvas> |

Descrever isolamento de contas, reinício, restauração, teste de comando repetido, compatibilidade antiga, indisponibilidade da rede e falha de escrita. Registrar testes impedidos e o motivo. Se corrigir uma falha, informar como reproduzi-la e o resultado de reexecutar o teste.

## Evidências visuais e documentação

| Cena e condição de captura | Inglês | Português | Espanhol, teclado e movimento reduzido |
| --- | --- | --- | --- |
| <cena, dimensão, tick> | <link real> | <link real> | <observações> |

Listar vídeos e medições antes/depois, incluindo ambiente gráfico e diferença de desempenho. Descrever os problemas de fluidez ou legibilidade observados. Citar os documentos atualizados e os históricos mantidos. Vincular a auditoria anterior quando houver.

## Parecer

Registrar o que está pronto, o que impede a liberação e como verificar a correção. Indicar situação distinta para execução local, homologação e publicação. Atualizar o roteiro e o índice de auditorias. Não apresentar pendências como aprovação.
