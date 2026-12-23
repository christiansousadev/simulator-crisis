# Relatório de validação · M01 · Central de Suporte (`help_desk`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [B01](../B01/README.md) · [B02](../B02/README.md) · [B03](../B03/README.md) · [B05](../B05/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | `b9edb66` + alterações desta entrega; regras `help_desk` versão `1.0.0` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright 1.63, servidores descartáveis 25179/28031 |
| Alterações | `backend/app/engine/support/modes/help_desk.py`, catálogo de casos em `cases.py`; interface em `frontend/src/components/support/*` (catálogo, barra superior, dock com Fila/Equipe/Indicadores/Registro, painel do chamado, briefing, resultado, histórico, abandono) e traduções `supportStrings.ts` + `locales/{pt-BR,es}/support.ts` |
| Compatibilidade | Clássico inalterado e acessível pelo catálogo; saves clássicos e de suporte coexistem nos três slots |
| Fora do escopo | Investigação entre relatos (M02), visitas (M03), passagem de turno (M04) |

## Regras

- Turno de 96 ticks (08:00–16:00); a partida abre pausada em `tick = 0` com `print_queue` (P4) e `sales_terminal` (P2). Demais chegadas em `floor(72 × i / (N − 2))`; a indisponibilidade coletiva (P1 `sales_outage` ou `company_network`, sorteada) chega em 36; no caos o penúltimo chamado vira o outro P1. Casos de rotina são sorteados em blocos embaralhados, sem P1.
- Dificuldades exatamente como na ficha: 10/14/18 chamados; 2 N1 + N2 + N3 (caos: 1 de cada); mínimos 7/11/15 fechados, SLA 70/80/85%, CSAT 65/75/80; nenhum P1 aberto às 16:00. Estagiário mostra a pergunta útil e explica a prioridade uma vez por categoria; caos oculta o alcance dos casos ambíguos até a pergunta `scope`. Prazos sempre visíveis.
- Vitória exige todos os mínimos (limites inclusivos) e nenhum P1 diferente de `closed`; sem amostra de SLA ou CSAT o mínimo não é atingido. Avaliação no tick 96 após as confirmações agendadas para 96. Resultado inclui insights (o que aconteceu, efeito e o que experimentar).

## Critérios de aceite (semente 101)

| Dado | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Fila padrão recém-aberta, avançar até 72 | `test_standard_queue_has_fourteen_ids_one_p1_at_36_and_nothing_after_72` | 14 IDs, um P1 em 36, nada após 72 | conforme | aprovado |
| P1 aberto em 36 respondido em 37 e confirmado em 42 | `test_p1_answered_at_37_and_confirmed_at_42_meets_both_deadlines` | ambos cumpridos | resposta 37, fechado 42, CSAT 100 | aprovado |
| Mesmo P1 rebaixado e confirmado em 43 | `test_downgrading_the_p1_keeps_the_original_deadline_and_counts_the_delay_once` | atraso original, uma violação | prazo 42, uma violação, CSAT 75 | aprovado |
| Técnico ocupado e comando repetido | `test_busy_agent_and_repeated_command` | 2ª atribuição falha, recibo original | conforme | aprovado |
| Recusa e restauração anterior à resposta | `test_refusal_reopens_once_and_a_restored_line_does_not_duplicate` | reabre uma vez em cada linha | conforme; `support_run_records` grava uma vez por `run_id` | aprovado |
| 11 fechados com P1 pendente | `test_eleven_closed_but_pending_p1_is_a_defeat` | derrota indicando o P1 | derrota, insight `p1_open` | aprovado |
| Clássico local e por convite | `test_classic_session_has_no_support_queue`, `test_hosted.py` | sem fila espúria | `support = null` | aprovado |
| Fluxo por teclado até o resultado e duas contas | `e2e/help-desk.spec.ts`, `test_support_games_are_isolated_per_account` | navegação por teclado; contas independentes | conforme | aprovado |

### Balanceamento observado

Estratégia de referência (`backend/tests/support_bot.py`): o “coordenador” só usa o que a tela mostra — pergunta adequada ao relato, solução inferida da resposta, atribuição ao nível mínimo suficiente, pausas quando a fila esvazia. Variação do intervalo de reação, sementes 101, 7, 2026, 555 e 9:

| Reação | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| a cada tick (5 min) | 5 vitórias · SLA 100% | 5 vitórias · SLA 100% | 5 vitórias · SLA 100% |
| a cada 2 ticks | 5 vitórias · SLA 100% | 5 vitórias · SLA 100% | 5 vitórias · SLA 94% · CSAT 99 |
| a cada 3 ticks | 5 vitórias · SLA 90% | 5 vitórias · SLA 93% | 5 vitórias · SLA 89% |
| a cada 4 ticks (20 min) | 5 vitórias · SLA 80–90% | 5 vitórias · SLA 93% | **5 derrotas** · SLA 83% (< 85%) |
| sem perguntar, solução “primeira da lista” | derrota | derrota | derrota |

Leitura: a diferença entre níveis aparece na pressão de prazo (P1 com 5 min de resposta, 18 chamados e 3 técnicos no caos) e na exigência de perguntar antes de agir. Os valores da ficha foram mantidos; nenhuma meta foi reduzida para os testes. A partida observada no navegador (captura `shift-result`) terminou em **derrota** com 14 fechados, SLA 71,4% (10/14) e CSAT 91,4: o roteiro de captura deixou três chamados sem resposta no início para encenar a recusa e o escalonamento — exatamente o erro que o resultado explica.

Conta manual de um indicador (captura `shift-result`): 10 chamados cumpriram resposta e confirmação; 14 fechados e nenhum aberto vencido → SLA = 100 × 10 ÷ 14 = 71,43%.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest tests/test_help_desk.py` | 16 aprovados |
| `backend/` · suíte completa com cobertura | 201 aprovados; `help_desk.py` 96% |
| `frontend/` · `npx playwright test help-desk` | 3 aprovados (catálogo por teclado e início pausado; chamado até a confirmação, revisão obsoleta, duas abas; abandono, resultado, histórico e volta ao clássico) |
| `frontend/` · `UPDATE_SCREENSHOTS=1 npx playwright test capture-help-desk` | 2 aprovados (EN e PT-BR) |

Navegador: nenhum erro de console no percurso exploratório (`page.on("console"/"pageerror")` vazio). Reconexão: o WebSocket reenvia o estado integral ao conectar; quadros com revisão/tick menores da mesma partida são descartados (`isStaleSupport`).

## Evidências visuais

| Cena (1600 × 1000, semente 101, padrão) | Inglês | Português |
| --- | --- | --- |
| `queue` — 08:00, dois primeiros chamados (P2 e P4), painel aberto | [queue.png](../../../../docs/screenshots/modos/help_desk/queue.png) | [queue-pt.png](../../../../docs/screenshots/modos/help_desk/queue-pt.png) |
| `escalation` — chamado de ERP com N1, escalado para N2, histórico | [escalation.png](../../../../docs/screenshots/modos/help_desk/escalation.png) | [escalation-pt.png](../../../../docs/screenshots/modos/help_desk/escalation-pt.png) |
| `reopened` — troca de toner recusada, “Reaberto 1×”, prazo 12:00 mantido | [reopened.png](../../../../docs/screenshots/modos/help_desk/reopened.png) | [reopened-pt.png](../../../../docs/screenshots/modos/help_desk/reopened-pt.png) |
| `shift-result` — metas, indicadores com amostra, insights | [shift-result.png](../../../../docs/screenshots/modos/help_desk/shift-result.png) | [shift-result-pt.png](../../../../docs/screenshots/modos/help_desk/shift-result-pt.png) |

Espanhol: textos verificados por teste de cobertura de IDs (`support.test.ts`) e por inspeção em navegador registrada em [B05](../B05/README.md). Vídeos do atendimento e do movimento reduzido: [B03/evidencias](../B03/evidencias/).

Problema encontrado e corrigido durante a captura: às 09:35 do turno o escritório escurecia porque a iluminação usava o relógio clássico (1 hora por tick). `sceneHour()` passou a usar `support.clock_minute`.

## Parecer

**Validada localmente.** Primeiro jogo de suporte completo, com vitória e derrota demonstradas por nível, persistência, recusa, escalonamento, resultado e repetição na mesma semente.

## Revisão de 22/12/2026 · contato em grupo e imprevistos

O [motor da Central](../../../../backend/app/engine/support/modes/help_desk.py) recebe `open_investigation`, `link_incident`, `unlink_incident` e `publish_group`. Este último exige de 1 a 18 destinatários distintos, todos vinculados ao mesmo grupo, e valida a lista antes de publicar `acknowledge` ou `investigating`.

No [teste de envio seletivo](../../../../backend/tests/test_help_desk.py), T-002 recebeu contato no tick 0 e T-001 no tick 1. O segundo aviso a T-002 preservou sua primeira resposta em 0. Ambos permaneceram em `new`. Uma lista duplicada e outra com um destinatário removido foram recusadas sem mudança da projeção pública.

Na revisão do cliente, [`SupportDock.tsx`](../../../../frontend/src/components/support/SupportDock.tsx) combina o filtro de prioridade com os filtros da fila. [`DeskGroups.tsx`](../../../../frontend/src/components/support/DeskGroups.tsx) apresenta os grupos e a seleção de destinatários. A repetição avulsa lê a semente e `events_enabled`. A iluminação de emergência e os visitantes da recepção derivam do estado de B04.

Os testes específicos do servidor fazem parte da [execução conjunta de B04](../B04/README.md) com 90 aprovações. As capturas anteriores permanecem identificadas pela rodada original.
