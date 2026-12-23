# Relatório de validação · M08 · Sala de Crise (`crisis_room`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M02](../M02/README.md) · [B04](../B04/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 22/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `0b72e72` (servidor) e `b0c5f9f` (cliente), mais o ajuste de líder em serviço de `029980a`; regras `crisis_room` versão `1.0.0`, roteiro `cr-1` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/crisis_room.py` (herda as regras de M02), quatro casos de crise e 12 setores em `cases.py`, cenários `gateway_dependency` e `notify_stalled` em `technical_investigation.py` (nunca sorteados por M02). Cliente: `components/support/CrisisPanels.tsx` (confiança, cartões com líder, informes, prazos e estabilidade, briefing, resultado com linha do tempo, anúncio acessível), integração em `InvestigationPanels.tsx`, aba “Crise” em `SupportDock.tsx`, medidor na barra superior, alerta do escritório por incidente em `office/supportRoster.ts`, reunião do líder em `office/behaviour/tasks.ts` e `officeLife.ts`, textos EN/PT-BR/ES em `i18n/crisisStrings.ts` e `locales/*/crisis.ts` |
| Compatibilidade | Reaproveita evidências, vínculos, hipótese, procedimento do N3 e confirmação individual de B04/M02. A ordem dos informes vem de `STATUS_STAGES` de `war_room.py`, sem alterar o painel de crise clássico. O rack só é recolorido na exibição, com o vocabulário clássico (`down`, `degraded`) |
| Fora do escopo | Classificação entre jogadores. Os recordes são pessoais. |

## Recordes pessoais · revisão de 22/12/2026

O histórico usa `result.summary.ranking_key` para comparar vitórias na mesma dificuldade, versão de regras e roteiro. A semente pode mudar os registros de contexto sem alterar o identificador do roteiro. Os critérios são mais pontos, mais fechamentos no SLA, menos minutos até restauração e menor tick final. O catálogo usa o roteiro vigente `cr-1`.

No [teste de classificação](../../../../backend/tests/test_support_records.py), duas vitórias de 550 pontos, sete chamados no SLA e 120 minutos de restauração no mesmo tick final dividem a primeira posição. A vitória de 121 minutos fica em terceiro, mesmo quando os dois melhores resultados estão fora da página consultada. A derrota de 600 pontos fica sem posição. São dados de teste específicos para desempate. O [relatório B05](../B05/README.md) registra a execução e a revisão do histórico nos três idiomas.

## Regras implementadas

- Turno de 96 ticks. Quedas em `srv-auth`, `srv-payment`, `srv-api-gw` e `srv-notify`, nesta ordem: estagiário 2 (ticks 0 e 36), padrão 3 (0, 4 e 48), caos 4 (0, 2, 30 e 50), com 2, 3 ou 4 relatos cada. Os dois primeiros relatos chegam na abertura e os demais nas idades 1 e 2. As prioridades são P1, P2 e P3 pela ordem de chegada. O P1 coletivo tem 1 tick para a primeira resposta e 8 para a resolução confirmada. Os setores seguem a ficha (Atendimento, Financeiro, Vendas, Diretoria e demais).
- Equipe: dois N1, um N3 e os líderes N2 da tabela (2, 2 e 3). `crisis_assign_lead {incident_id, agent_id}` aceita um líder por incidente e um incidente ativo por líder. A troca é atômica e não reinicia prazos nem evidências. A primeira designação registra o reconhecimento. O líder precisa estar em serviço. Enquanto lidera, só recebe relatos do próprio incidente.
- `publish_update {incident_id, template_id}` publica `investigating` (exige líder e um vínculo), `identified` (exige hipótese sustentada) e `mitigating` (exige procedimento iniciado), nessa ordem, uma vez cada. O mesmo comando com `ticket_id` continua sendo o contato individual de M01. O informe de recuperação é automático.
- O procedimento correto inicia dois ticks completos de observação. Uma recaída sorteada pela semente (padrão 1, caos 2) zera só essa contagem. No segundo tick saudável o serviço fica restaurado, o líder é liberado e cada relato vinculado recebe a confirmação no tick seguinte. Um relato vinculado à queda errada recusa a correção, volta a `triaged` sem vínculo, com histórico e prazo original, e pode ser vinculado à queda certa para um reteste sem nova mitigação.
- Confiança (100/90/80): −10 uma vez por primeiro informe atrasado (ou no momento da restauração sem ele) e −15 uma vez por restauração atrasada. Chegar a zero é derrota imediata. A vitória exige todos os serviços restaurados, todos os relatos fechados, os três informes de cada incidente e confiança ≥ 50. O jogo termina antes se tudo estiver cumprido depois da última chegada.
- Pontos = `100 × restaurados no prazo + 30 × primeiros informes no prazo + 10 × chamados no SLA + confiança final`.

## Critérios de aceite (semente 808)

| Dado | Teste | Resultado |
| --- | --- | --- |
| Dois incidentes e um líder ocupado | `test_a_busy_lead_keeps_one_valid_assignment_and_no_deadline_restarts` | `lead_busy`; troca atômica mantém o reconhecimento e os prazos · aprovado |
| Pagamento vinculado à autenticação | `test_a_wrong_link_is_refused_once_unlinked_and_keeps_its_deadline` | uma recusa, desvinculado (`unlinked/refused`), prazo igual, depois fechado na queda certa · aprovado |
| Sem diagnóstico, `identified` ou repetição | `test_updates_follow_the_stages_with_verified_facts_and_never_twice` | `stage_not_supported`, `stage_out_of_order`, `stage_already_published`; confiança intacta · aprovado |
| P1 coletivo de 0 respondido em 1 | `test_collective_p1_closes_within_its_window_after_two_healthy_ticks` | correção em 5, restauração em 7, confirmação em 8 = prazo 8 · aprovado |
| Incidente de 4 no padrão, informe em 7 ou 8 | `test_first_update_of_the_incident_at_4_is_on_time_at_7_and_costs_10_once_at_8` | 7 sem perda; 8 com −10 único, igual após restaurar · aprovado |
| Recaída antes do segundo tick | `test_a_relapse_restarts_only_the_stability_count_and_holds_the_lead` | correção em 9, recaída, restaurado em 13; líder só liberado em 13 · aprovado |
| Só dois de três solicitantes confirmam | `test_one_requester_still_pending_blocks_the_victory_until_it_confirms` | terceiro pendente sem vitória, fechado depois · aprovado |
| Confiança 50 e última confirmação em 96 | `test_last_confirmation_at_96_gives_one_victory_with_it_counted` | vitória única em 96 com a confirmação contada · aprovado |
| Informe obrigatório ausente | `test_a_missing_update_is_a_defeat_naming_it` | derrota em 96, `missing` com `mitigating` de cada incidente · aprovado |
| Confiança zero | `test_confidence_at_zero_ends_the_crisis_at_once` | derrota imediata `confidence_zero` · aprovado |
| Restauração da sessão e catálogo | `test_api_start_restore_mid_crisis_and_catalog` | blocos idênticos após salvar e carregar; envelope com os dois alvos recusado com 422 · aprovado |
| Gabarito | `test_projection_never_reveals_the_cause_or_the_grouping` | sem causa oculta, caso ou recaídas sorteadas na projeção · aprovado |

### Balanceamento observado e placar

| Estratégia (sementes 808, 7, 1111) | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| Referência: líder, vínculo e informe imediatos; leitura de métricas; N3 no procedimento | vitória · 400 · fim 44 | vitória · 560 · fim 56 | vitória · 730–740 · fim 58 |
| Um único líder para tudo | vitória · 400 | vitória · 510–560 (confiança 80–90) | vitória · 680–690 (confiança 70) |
| Primeiro informe 5 ticks depois | derrota (informes ausentes após a restauração) | derrota · confiança 60 | derrota · confiança 40 |
| Sem publicar `identified` | derrota | derrota | derrota |

Recálculo do padrão de referência: 3 serviços no prazo (300) + 3 primeiros informes no prazo (90) + 8 de 9 chamados no SLA (80) + confiança 90 = **560**, igual ao servidor e à tela. Comparado ao exemplo da ficha (550), há um chamado a mais no SLA. Na estratégia de referência a coordenação humana é o desafio. A tabela mostra que comunicação atrasada ou ausente decide a partida, enquanto concentrar tudo num líder custa confiança e pontos.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 309 aprovados no commit do servidor (18 de M08), 325 após M10 |
| `frontend/` · `tsc`, `eslint --max-warnings 0`, `vitest run` (support e lifeSim) | aprovados; 3 testes de M08 (alerta gradual, rack, textos) e 1 da reunião do líder |
| `frontend/` · `npx playwright test support-crisis-room` | 2 aprovados (1,7 min) |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test capture-crisis-room` | 3 aprovados (EN, PT-BR, espanhol a 390 px) |

## Evidências visuais

| Cena (1600 × 1000, semente 808, padrão) | Inglês | Português |
| --- | --- | --- |
| `parallel-incidents`: 08h20, autenticação com líder, pagamentos recém-chegados sem líder | [parallel-incidents.png](../../../../docs/screenshots/modos/crisis_room/parallel-incidents.png) | [parallel-incidents-pt.png](../../../../docs/screenshots/modos/crisis_room/parallel-incidents-pt.png) |
| `status-update`: 08h30, diagnóstico de pagamentos sustentado, “Identificado” disponível e prazo de restauração às 10h20; autenticação “voltando · 1 de 2 verificações” | [status-update.png](../../../../docs/screenshots/modos/crisis_room/status-update.png) | [status-update-pt.png](../../../../docs/screenshots/modos/crisis_room/status-update-pt.png) |
| `recovery`: 08h35, autenticação restaurada e o P1 aguardando a confirmação das 08h40 | [recovery.png](../../../../docs/screenshots/modos/crisis_room/recovery.png) | [recovery-pt.png](../../../../docs/screenshots/modos/crisis_room/recovery-pt.png) |
| `debrief`: vitória, 560 pontos com as parcelas, linha do tempo das três quedas com os dois prazos e a recaída | [debrief.png](../../../../docs/screenshots/modos/crisis_room/debrief.png) | [debrief-pt.png](../../../../docs/screenshots/modos/crisis_room/debrief-pt.png) |

Vídeo: [coordination.webm](evidencias/coordination.webm). Das 08h15 às 09h10 o painel alterna entre as duas quedas, o líder novo vai ao quadro da sala de reunião com colegas e o rack passa de fora do ar a degradado e a normal. Espanhol verificado a 390 × 844 (“Confianza de la operación”) e pelo teste de textos.

## Observações

- O efeito exibido para recaídas passou a ter texto próprio (“cada recaída reiniciou a observação”). A primeira captura usava o texto de tentativa errada.
- O chip de confiança nas metas repete o medidor ao lado. Os dois foram mantidos porque o chip mostra a meta (≥ 50) e o medidor mostra o histórico e as perdas.

## Parecer

**Validada localmente.** Crises simultâneas, liderança, informes verificados, estabilidade com recaída, confirmações individuais, confiança e placar funcionam no servidor e aparecem no painel, no rack e no escritório nas três línguas.
