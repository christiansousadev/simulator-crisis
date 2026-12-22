# Roteiro de execução

[Índice dos arquivos](README.md) · [Protocolo de validação](qualidade/validacao.md) · [Modelo de auditoria](modelos/auditoria.md)

O código da entrega serve para identificar dependências e relatórios. Trabalhe por resultados jogáveis. Entregas técnicas podem compartilhar uma mudança com a primeira modalidade que as utiliza. Verifique o relatório e o repositório antes de escolher o próximo item.

## Ordem sugerida

| Entrega | Depende de | Resultado que permite concluir | Situação |
| --- | --- | --- | --- |
| P00 · Identidade e plano | Projeto atual | Marca aplicada, abertura capturada e documentação verificada | [Validada no escopo descrito](../audits/reports/implementacoes/P00/README.md) |
| [B01 · Motor](base/01-motor-e-persistencia.md) | P00 | Sessão de teste isolada com relógio, comando, salvamento e retomada | [Validada (local)](../audits/reports/implementacoes/B01/README.md) |
| [B02 · Atendimento](base/02-chamados-e-indicadores.md) | B01 | Um chamado completo, uma recusa e os indicadores calculados no servidor | [Validada](../audits/reports/implementacoes/B02/README.md) |
| [B03 · Equipe](base/03-equipe-e-animacoes.md) | B02 | N1/N2/N3, pausas, trabalho e retorno com movimento reduzido | [Validada no escopo de M01](../audits/reports/implementacoes/B03/README.md) |
| [B05 · Navegação](base/05-menu-e-navegacao.md) | B01 | Catálogo ligado ao servidor e retorno seguro ao menu | [Validada (local)](../audits/reports/implementacoes/B05/README.md) |
| [M13 · Clássico e Livre](modos/13-classico-e-livre.md) | B05 | Acesso à campanha, modo livre, personalizados e slots antigos | [Validada (local)](../audits/reports/implementacoes/M13/README.md) |
| [M01 · Central](modos/01-central-de-suporte.md) | B01–B03, B05, M13 | Primeiro turno completo com metas, resumo e nova tentativa | [Validada (local)](../audits/reports/implementacoes/M01/README.md) |
| [M03 · Presencial](modos/03-suporte-presencial.md) | M01, B03 | Técnico vai ao destino com a peça, testa o reparo e retorna | [Validada (local)](../audits/reports/implementacoes/M03/README.md) |
| [B04 · Correlação](base/04-correlacao-e-eventos.md) | M01 | Agrupamento, confirmação individual e agenda determinística | [Validada com pendências (local)](../audits/reports/implementacoes/B04/README.md) |
| [M02 · Investigação](modos/02-investigacao-tecnica.md) | M01, B04 | Hipótese sustentada por pistas, correção e validação da causa | [Validada (local)](../audits/reports/implementacoes/M02/README.md) |
| [M11 · Carreira inicial](modos/11-carreira.md) | M01, M02, M03 | Cargos iniciais, XP persistente e promoção sem duplicação | [Validada (local)](../audits/reports/implementacoes/M11/README.md) |
| [M04 · Plantão](modos/04-plantao-noturno.md) | M01–M03 | Passagem de turno com pendências e equipe de sobreaviso | [Validada (local)](../audits/reports/implementacoes/M04/README.md) |
| [M09 · Contra o Relógio](modos/09-contra-o-relogio.md) | M01 | Prova de 48 ticks e recorde reproduzível | [Validada (local)](../audits/reports/implementacoes/M09/README.md) |
| [M08 · Sala de Crise](modos/08-sala-de-crise.md) | M01, M02 | Comando de crise, comunicação e recuperação sustentada | [Validada (local)](../audits/reports/implementacoes/M08/README.md) |
| [M10 · Sobrevivência](modos/10-sobrevivencia.md) | M04, M08 | Turnos contínuos, salvamento, derrota e retirada válida | [Validada (local)](../audits/reports/implementacoes/M10/README.md) |
| [M05 · Gestão](modos/05-gestao-de-ti.md) | M01–M03 | Vinte turnos, escala e fechamento financeiro conferido | [Validada (local)](../audits/reports/implementacoes/M05/README.md) |
| [M07 · Empresa](modos/07-empresa-de-suporte.md) | M05 | Contratos, risco de cancelamento e dois fechamentos mensais | [Validada (local)](../audits/reports/implementacoes/M07/README.md) |
| [M06 · Provedor](modos/06-provedor-de-internet.md) | M01–M03 | Falhas de área sobrepostas, retorno parcial e orçamento | [Validada (local)](../audits/reports/implementacoes/M06/README.md) |
| [M11 · Carreira completa](modos/11-carreira.md) | M11 inicial, M01–M10 | Dez cargos até CTO e trilha final alcançável | [Validada (local)](../audits/reports/implementacoes/M11/README.md) |
| [M12 · Desafios e recordes](modos/12-desafios-diarios.md) | M01, M02, M03, M09, M11 | Tentativa diária, treino e classificação por condições | [Validada (local)](../audits/reports/implementacoes/M12/README.md) |
| Q01 · Revisão integrada | Todas as anteriores | [Validação completa](qualidade/validacao.md) em local e hospedado com evidências | [Validada em ambiente local e Docker](../audits/reports/implementacoes/Q01/README.md) |

As dependências são mínimas. A ordem da tabela prioriza uma partida de atendimento completa antes da gestão. A primeira sequência B01 → M01 pode avançar em conjunto em uma única solicitação de implementação da Central. Durante a construção das bases, use testes de integração isolados e não exponha modos incompletos. Para B04 e M02, monte primeiro a fixture de investigação e depois o jogo que a utiliza. A carreira é uma única trilha em duas entregas, com um único relatório M11 atualizado nas duas fases.

## Como registrar o avanço

- Use **Planejada**, **Em implementação**, **Em validação**, **Validada** ou **Bloqueada**. Anote no relatório a data, revisão avaliada, ambiente, testes reais, imagens verificadas, riscos e pendências. Atualize a situação no arquivo afetado e nesta tabela com link relativo ao relatório. Em M11 diferencie os dois marcos.
- Se uma regra mudar, ajuste no mesmo trabalho a fonte da regra, exemplos numéricos, testes, traduções, instruções e imagens que passam a divergir. Preserve os valores anteriores em relatórios históricos datados. Explique mudança de balanceamento com dados observados por dificuldade.
- Antes de Q01, comparar as contagens atuais do catálogo com o índice, verificar migração a partir de um save clássico anterior, alternar entre os dez modos e repetir os percursos de carreira e desafio em duas contas independentes. Falhas conhecidas continuam visíveis até novo teste.
- O objetivo de Q01 é comprovar o funcionamento da versão candidata. Publicar, fazer push, mudar o nome do repositório remoto ou migrar dados reais depende do pedido de entrega correspondente.
