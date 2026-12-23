# Relatório de validação · M09 · Contra o Relógio (`time_attack`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M01](../M01/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 22/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `68f2edb` (servidor) e `d1cc7ea` (cliente); regras `time_attack` versão `1.0.0`, roteiro `ta-1` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/time_attack.py` (quatro ondas fixas, término antecipado, aviso dos 30 minutos, placar), registro em `modes/__init__.py`. Cliente: `components/support/TimePanels.tsx` (faixa de ondas, aba “Relógio”, estimativa, placar, briefing, dados do chamado), ordenação da fila em `SupportDock.tsx` e `useSupportStore.ts`, chips e cena no catálogo, textos EN/PT-BR/ES em `i18n/timeStrings.ts` e `locales/*/time.ts`. Correção transversal: o título das metas do briefing passou a usar o horário real do fim da partida (antes dizia 16:00 também no plantão e neste modo) |
| Compatibilidade | Reaproveita catálogo de casos, níveis, tempos de trabalho, respostas, confirmação, prazos, indicadores, saves e histórico de M01/B01–B03. Nenhuma ação exclusiva: só os comandos comuns. Clássico e demais jogos sem mudança de regra |
| Fora do escopo | Classificação entre jogadores. Os recordes são pessoais. |

## Recordes pessoais · revisão de 22/12/2026

O histórico compara vitórias na mesma dificuldade, versão, roteiro e semente. O servidor usa `result.summary.ranking_key` para ordenar por pontos, mais fechamentos no SLA, menos reaberturas e menor tick final. O cartão do catálogo mostra pontos e semente do grupo elegível mais recente no roteiro vigente `ta-1`.

O [teste dos recordes](../../../../backend/tests/test_support_records.py) usa resultados controlados para conferir a leitura de registros anteriores. Em empate de 580 pontos, oito fechamentos no SLA e zero reaberturas, a conclusão em 42 vence a de 43. Um placar maior de outra semente, outra versão, outra dificuldade, outro perfil ou uma tentativa diária não altera essa ordem. O [relatório B05](../B05/README.md) registra a execução e a revisão do histórico nos três idiomas.

## Regras implementadas

- 48 ticks (08h00–12h00, 4min48s em 1×). Abre em pausa no tick 0 com a primeira onda. Equipe da ficha: estagiário 2 N1 · 1 N2 · 1 N3; padrão e caos 1 N1 · 1 N2 · 1 N3.
- Quatro ondas nos ticks 0, 10, 22 e 34, com as colunas da ficha. A dificuldade usa as 2, 3 ou 4 primeiras colunas (8/12/16 casos). A semente embaralha a ordem dentro da onda e os nomes fictícios, nunca a distribuição ou os horários. Antes da chegada, o estado público só mostra horário e volume (`next_wave`). A onda é emitida uma única vez, inclusive após restaurar o save.
- Visibilidade por dificuldade: estagiário vê o nível sugerido; estagiário e padrão veem o tempo de serviço após a triagem; caos vê o tempo de serviço após o primeiro contato e só conhece o alcance dos casos ambíguos depois de perguntar. O prazo vigente aparece em todos os níveis.
- Término antecipado quando as quatro ondas chegaram e todos os casos estão `closed`. Caso contrário termina em 48, depois de processar as confirmações daquele tick. Uma confirmação prevista para 49 fica pendente.
- Vitória: mínimo de fechamentos (6/10/14), SLA mínimo (70/80/85%, sem arredondamento, sem amostra não cumpre) e nenhum P1 aberto.
- Placar calculado uma única vez no servidor: P1 120 · P2 80 · P3 50 · P4 30 pela prioridade efetiva, inteiro no prazo de resolução e metade com atraso. −15 por reabertura confirmada. Bônus de `10 × (48 − tick_final)` só em vitória com todos os casos fechados. Total = `max(0, atendimento − descontos + bônus)`. Durante a partida aparece só a estimativa, marcada como tal.
- Aviso dos 30 minutos finais (tick 42): um evento `final_minutes` com os P1 pendentes, texto na barra superior, um único som opcional e anúncio para leitor de tela.

## Critérios de aceite (semente 909)

| Dado | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Padrão no tick 9 → 10 e restauração | `test_wave_at_10_survives_a_restore_without_being_emitted_twice` | seis IDs únicos, próxima onda em 22 | 6 IDs, `next_wave.tick = 22`, 2 eventos `wave_released` após restaurar e avançar | aprovado |
| Fila vazia no tick 8 | `test_empty_queue_waits_for_the_next_wave_without_settling` | aguarda a segunda onda | sem resultado em 9 | aprovado |
| P1 de 10 respondido em 11 | `test_p1_of_10_closed_at_16_is_worth_120_and_at_17_only_60` | 120 em 16, 60 em 17 | 120 e 60 | aprovado |
| Mesmo roteiro com pausas e retomadas | `test_same_decisions_give_the_same_result_and_final_tick` + E2E | resultado e tick final idênticos | resumo idêntico com restauração a cada 10 ticks; navegador em 5× e 2×→5× reproduz 840 pontos e fim em 44 | aprovado |
| Soluções terminam em 47 e 48 | `test_confirmation_due_at_48_counts_and_the_one_due_at_49_stays_pending` | a primeira entra, a segunda fica pendente | impressora fechada em 48, ERP `resolved`, bônus 0 | aprovado |
| Metas numéricas com um P1 aberto | `test_numeric_goals_with_an_open_p1_are_a_defeat_without_time_bonus` | derrota com o ID e bônus zero | derrota, `no_open_p1.tickets = [T-006]`, bônus 0, fim em 48 | aprovado |
| Exemplo de oito casos no prazo | `test_intern_example_eight_on_time_closed_at_42_scores_580_once` | 580 uma única vez, também após reconexão | 520 + 60 = 580; resultado e evento `run_finished` únicos após restaurar | aprovado |
| Duas contas e partida encerrada | `test_hosted.py::test_time_attack_finished_run_rejects_replays_and_other_accounts` | sem mutação nem exposição | reenvio devolve o mesmo recibo; comando novo `run_finished`; outra conta `run_not_active` | aprovado |
| Reabertura e resposta repetida | `test_reopening_costs_15_and_the_answer_twice_gives_no_extra_points` | −15, sem pontos extras | `penalty = 15`, primeira resposta preservada | aprovado |
| Visibilidade por dificuldade | `test_visibility_by_difficulty` | sugestão/tempo conforme a ficha | conforme | aprovado |
| Ordem por teclado e foco | `e2e/support-time-attack.spec.ts` | a ordenação muda e o item continua selecionado | `priority` por setas, P1 segue `data-selected` | aprovado |

### Recálculo do placar de referência

Partida das capturas (padrão, semente 909, decisões em `frontend/e2e/fixtures/time-attack-909-standard.json`): 12 casos (2 P1, 4 P2, 3 P3, 3 P4), todos fechados no prazo de resolução, nenhuma reabertura, término em 44 (11h40).

`2 × 120 + 4 × 80 + 3 × 50 + 3 × 30 = 240 + 320 + 150 + 90 = 800`; bônus `10 × (48 − 44) = 40`; total **840**, igual ao servidor e à tela. O SLA é 91,7% (11/12) porque um chamado teve a primeira resposta atrasada. Isso conta para o SLA, mas não para o placar, que usa o prazo de resolução.

### Resultados por velocidade

O placar só depende de ticks do servidor. O relógio do navegador nunca entra no cálculo.

| Execução | Velocidade | Tick final | Total |
| --- | --- | ---: | ---: |
| Estratégia no servidor (teste, sem tempo real) | — | 44 | 840 |
| E2E `support-time-attack` | 5× | 44 | 840 |
| Captura EN com vídeo | 5× → 2× → 5× | 44 | 840 |
| Captura PT-BR | 5× | 44 | 840 |

Não houve partida completa em 1× no navegador (4min48s). A equivalência em 1× decorre da mesma regra: a velocidade só altera o intervalo real entre ticks.

### Balanceamento observado

| Estratégia | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| Referência (pergunta certa, menor nível qualificado), sementes 909, 7, 1111 | vitória · fim 40 · 600 | vitória · fim 40 · 880 | vitória · fim 41 · 1100 |
| Gulosa (ordem de chegada, sempre o maior nível livre), semente 909 | vitória · 600 | vitória · SLA 83,3% · 760 | vitória · SLA 93,8% · 1030 |
| Ignora o P1 de vendas | derrota | derrota | derrota |

A diferença entre estratégias aparece no placar e no tick final. Usar o N3 em casos simples atrasa P2 e derruba o SLA do padrão para perto do mínimo. Valores da ficha mantidos.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 291 aprovados (16 de M09 e 1 hospedado) |
| `backend/` · `ruff check .` | limpo |
| `frontend/` · `npx tsc --noEmit`, `npx eslint … --max-warnings 0` | aprovados |
| `frontend/` · `npx vitest run src/components/support/support.test.ts` | 20 aprovados (3 de M09: ordenação, estado, textos nas três línguas) |
| `frontend/` · `npx playwright test support-time-attack` | 2 aprovados |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test capture-time-attack` | 3 aprovados (EN, PT-BR e inspeção em espanhol a 390 px), 3,9 min |

## Evidências visuais

| Cena (1600 × 1000, semente 909, padrão) | Inglês | Português |
| --- | --- | --- |
| `start`: 08h00 em pausa, 240 min, três casos, faixa com quatro marcas e aba Relógio | [start.png](../../../../docs/screenshots/modos/time_attack/start.png) | [start-pt.png](../../../../docs/screenshots/modos/time_attack/start-pt.png) |
| `rush`: 08h50, chegada do P1 “Todas as lojas pararam” com o N3 ainda no perfil do ERP | [rush.png](../../../../docs/screenshots/modos/time_attack/rush.png) | [rush-pt.png](../../../../docs/screenshots/modos/time_attack/rush-pt.png) |
| `final-minutes`: 11h30, “Últimos 30 min”, duas pendências, estimativa de 670 | [final-minutes.png](../../../../docs/screenshots/modos/time_attack/final-minutes.png) | [final-minutes-pt.png](../../../../docs/screenshots/modos/time_attack/final-minutes-pt.png) |
| `score`: tudo fechado às 11h40, 800 + 40 = 840, metas, indicadores e “Jogar de novo (mesmas condições)” | [score.png](../../../../docs/screenshots/modos/time_attack/score.png) | [score-pt.png](../../../../docs/screenshots/modos/time_attack/score-pt.png) |

A [gravação de 23,92 segundos](evidencias/countdown.webm) foi refeita em 22/12. A troca de velocidade passou a aguardar a resposta da API e os dois idiomas conferem o total de 840 pontos. A partir das 10h40, a onda das 10h50 entra com os cartões em sequência em 2×, a velocidade muda para 5×, aparecem os últimos 30 minutos e a partida encerra antecipadamente com o placar. Espanhol verificado em 390 × 844 (“Últimos 30 min”, “Todas las olas llegaron”) e pelo teste de textos.

## Observações

- O aviso dos 30 minutos mostra quantos P1 estão pendentes. Na partida de referência eram zero, e as duas pendências eram P2/P3.
- O briefing reabre ao continuar uma partida parada no tick 0, como nos demais jogos. Os testes começam e pausam na mesma ação para manter o tick 0.

## Parecer

**Validada localmente.** As quatro ondas, o término antecipado, as metas e o placar único funcionam no servidor, se mantêm após salvar e restaurar e aparecem na barra, na aba Relógio e no resultado nas três línguas.
