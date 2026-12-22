# Registro de progresso da expansão

[Índice](README.md) · [Roteiro](roteiro.md) · [Validação](qualidade/validacao.md) · [Auditorias](../audits/reports/implementacoes/README.md)

Registro persistente da execução das entregas de `implementacoes/`. Atualizar a cada etapa relevante e antes de qualquer interrupção. Não substitui a verificação do código e do Git.

**Legenda** · `[ ]` Planejada · `[~]` Em implementação · `[T]` Em validação · `[X]` Validada · `[!]` Bloqueada

## Objetivo geral

Transformar o IncidentZero em **IncidentZero — IT Support & Operations Simulator**: dez jogos de suporte e operações, carreira até CTO e desafios diários sobre um núcleo de servidor compartilhado, preservando o jogo clássico (seis missões, modo livre, personalizados), os saves, os perfis, a PWA, a hospedagem por convite, o isolamento entre contas e a sala de servidores pronta com cinco racks, sem modo de construção.

## Situação atual

- Branch `feature/living-office-and-professional-polish`. Commits locais, sem push.
- Windows 11 com Python 3.12.5 (`backend/.venv`), Node 24.24.0 e npm 11.21.3 temporários. O Node 22 original do sistema foi preservado.
- Baseline antes da expansão (2026-12-21): backend 161 testes, ruff limpo; frontend `tsc` e Vitest aprovados.

## Entregas

| Estado | Entrega | Observação | Auditoria |
| --- | --- | --- | --- |
| [X] | P00 · Identidade e plano | Validada antes desta execução (commit `b9edb66` registra o trabalho local existente) | [P00](../audits/reports/implementacoes/P00/README.md) |
| [X] | B01 · Motor, API e persistência | Núcleo `backend/app/engine/support/`, rotas `/api/modes*` e `/api/support/*`, bloco `runtime_json.support` v1, migração `a9c1d2e3f4b5`. Validação local e hospedada em TestClient; Docker não executado | [B01](../audits/reports/implementacoes/B01/README.md) |
| [X] | B02 · Chamados, SLA e indicadores | Oito estados, prazos P1–P4, SLA/CSAT/TME/TMA/FCR/reabertura/backlog no servidor | [B02](../audits/reports/implementacoes/B02/README.md) |
| [X] | B03 · Equipe e animações | Validada no escopo de M01: energia/pausa/cobertura, atores e poses (ligação, escuta, digitação, alívio, chamar colega, café), movimento reduzido, vídeos 1×/5×, A/B de desempenho sem regressão demonstrada | [B03](../audits/reports/implementacoes/B03/README.md) |
| [X] | B05 · Menu e navegação | Catálogo, briefing, troca, resultado, histórico, continuar e slots validados; carreira (M11), desafio diário (M12) e Academia de suporte (`8c555e8`: Triagem, Diagnóstico e Visita, 10 testes, E2E EN/PT-BR, 10 capturas) | [B05](../audits/reports/implementacoes/B05/README.md) |
| [X] | M13 · Clássico e Livre | Catálogo → seletor clássico, regra dos 720 ticks, restauração cruzada, 10 capturas EN/PT-BR | [M13](../audits/reports/implementacoes/M13/README.md) |
| [X] | M01 · Central de Suporte | Jogável; aceite backend, E2E, capturas EN/PT-BR, balanceamento observado | [M01](../audits/reports/implementacoes/M01/README.md) |
| [X] | M03 · Suporte Presencial | Visitas, estoque, reposição, cancelamento, rotas, maleta; 14 testes, E2E, capturas e vídeo | [M03](../audits/reports/implementacoes/M03/README.md) |
| [X] | B04 · Correlação e eventos | Correlação (investigações, vínculos, reteste, recusa, precisão/cobertura) e baralho de imprevistos (8 cartas elegíveis na Central, decisão com prazo e opção automática, contagens fechadas preservadas). Pendências registradas: lição da Academia, `open_investigation` na fila livre, contato em lote | [B04](../audits/reports/implementacoes/B04/README.md) |
| [X] | M02 · Investigação Técnica | Ondas, três cenários, coleta, hipótese, procedimento, recuperação, caso local; 12 testes, E2E, capturas EN/PT-BR e vídeo | [M02](../audits/reports/implementacoes/M02/README.md) |
| [X] | M11 · Carreira (inicial) | Estagiário → Analista N3 com os jogos reais; XP, marcos e recibo únicos no servidor; promoção animada e acessível; 13 testes + isolamento hospedado, E2E, capturas EN/PT-BR e vídeo | [M11](../audits/reports/implementacoes/M11/README.md) |
| [X] | M04 · Plantão Noturno | Servidor `1d91ce4`, cliente `6f48112`, roteiro de capturas corrigido em `b0c5f9f`; 19 testes, E2E 2/2, capturas EN/PT-BR, vídeos da virada e da manhã, espanhol inspecionado | [M04](../audits/reports/implementacoes/M04/README.md) |
| [X] | M09 · Contra o Relógio | Servidor `68f2edb`, cliente `d1cc7ea`; 16 testes + hospedado, E2E 2/2, placar 840 conferido em 5× e 2×→5×, capturas EN/PT-BR, vídeo, espanhol a 390 px | [M09](../audits/reports/implementacoes/M09/README.md) |
| [X] | M08 · Sala de Crise | Servidor `0b72e72`, cliente `b0c5f9f`; 18 testes, E2E 2/2, capturas EN/PT-BR, vídeo, espanhol a 390 px | [M08](../audits/reports/implementacoes/M08/README.md) |
| [X] | M10 · Sobrevivência | Dez capturas EN/PT-BR e vídeo da troca. 20 testes do modo aprovados, barra de oito horas e passagem às 15h, 23h e 7h. | [M10](../audits/reports/implementacoes/M10/README.md) |
| [X] | M05 · Gestão de TI | Seis capturas EN/PT-BR, vídeo de treinamento e mês encerrado com R$ 8.120. Vitória e derrota nos três níveis. | [M05](../audits/reports/implementacoes/M05/README.md) |
| [X] | M07 · Empresa de Suporte | 14 capturas EN/PT-BR, visita após assinatura, risco no dia 4, cancelamento no dia 5 e lucro de R$ 126.250 no dia 40. | [M07](../audits/reports/implementacoes/M07/README.md) |
| [X] | M06 · Provedor de Internet | Dez capturas EN/PT-BR, leitura regional, despacho e 18.020 assinante-minutos de impacto no padrão. | [M06](../audits/reports/implementacoes/M06/README.md) |
| [X] | M11 · Carreira (completa) | `c68eac1` + `8c555e8`: trilha real até CTO com 11 vitórias (1.150 XP); retrospectiva do CTO lida dos recibos; captura `cto-retrospective` EN/PT-BR | [M11](../audits/reports/implementacoes/M11/README.md) |
| [X] | M12 · Desafios Diários | Servidor `741ca4f`, cliente `3caa95e` e `8c555e8`; 13 testes; E2E 5/5 com a Academia (oficial, recarga, resultado de 1.400, treino, espanhol a 390 px); 8 capturas e vídeo | [M12](../audits/reports/implementacoes/M12/README.md) |
| [X] | Q01 · Revisão integrada | 449 testes no servidor, 955 no frontend, 112 E2E em lotes e dois de produção. HTTPS e restauração em Docker local. | [Q01](../audits/reports/implementacoes/Q01/README.md) |

## Decisões tomadas

1. **Um laço por sessão.** `SimulationEngine` ganhou `self.support`. Com suporte ativo, o tick despacha para `SupportRun.advance()` e o clássico fica congelado; o intervalo real é `tick_rate_seconds × 6` (6 s / 3 s / 1,2 s em 1×/2×/5×).
2. **Revisão = decisões aceitas.** `revision` sobe uma vez por comando aceito (e na restauração de slot), não a cada tick. Assim 5× não invalida cliques legítimos; a validação de domínio (agente ocupado, estado do chamado) cobre a mudança de estado pelo relógio. Registrado na auditoria B01.
3. **Gerador próprio por partida.** `random.Random(seed)` com estado no bloco `support`, independente do gerador clássico e do relógio real.
4. **Erros localizáveis.** Domínio e conflitos respondem `{"detail": {"code", "params"}}`; o cliente traduz pelo código.
5. **Clássico isolado.** Rotas de mutação clássicas (`incidents`, `mitigations`, `services`, `staff`, `upgrades`, `dilemmas`, `infrastructure`, `tutorial`) recebem a dependência `require_classic` e respondem 409 `support_mode_active` durante um jogo de suporte.
6. **Resultado permanente.** `support_run_records` (PK = `run_id`) fora dos slots; gravação idempotente.
7. **Personagens.** Agentes de suporte entram no mesmo `LifeSim` como atores `engineer` com ID do agente; o campo `duty` traduz o estado confirmado em pose (telefone/headset, escuta, digitação da solução, alívio, chamar colega, café). Novas poses sentadas no animador: `deskCallPose`, `deskReliefPose`, `deskCallOverPose`.
8. **Iluminação.** `sceneHour()` usa `support.clock_minute` no suporte; o clássico mantém 1 hora por tick.
9. **Imprevistos não somam chamados.** As cartas de B04 convertem ou antecipam casos já previstos (contagens fechadas da ficha); sem caso previsto, a fila fica como estava.
10. **Rack só na exibição.** O diagnóstico de M02 recolore o rack na projeção (`_displayed_services`); o estado clássico dos serviços nunca é alterado por um jogo de suporte.
11. **N3 com relato vinculado.** `apply_runbook` aceita o N3 que segura um relato da mesma investigação (ajuste à ficha, coberto por teste).
12. **Carreira fora dos slots.** Perfil (`support_career_profiles`) e recibos (`support_career_receipts`, PK = `run_id` original) liquidados na transação do resultado. Missão desatualizada paga 0 (`mission_outdated`); falha de gravação é refeita ao abrir a carreira. Semente da carreira sorteada no servidor (`SUPPORT_FIXTURE_SEED` só fora de produção).
13. **Fatos de carreira medidos no servidor.** Gancho `career_facts` por modo (`first_contact_closures` = numerador do FCR, `first_time_visits`, `first_try_hypotheses`) gravado em `result.facts`.
14. **Plantão compõe regras validadas.** `night_shift` delega a onda das 00h a `TechnicalInvestigationMode` e a visita das 02h a `FieldSupportMode` sobre as mesmas chaves de `mode_state`; o N3 de sobreaviso é remoto (fora do escritório) e a passagem valida o nível do responsável pelo que o jogador vê (nível atual e P1 declarado), nunca pelo nível oculto do caso.
15. **E2E por reprodução.** Partidas longas no navegador usam decisões gravadas pela estratégia de referência (`frontend/e2e/fixtures/*.json`), reaplicadas tick a tick pelas rotas públicas (`replayUntil`); sem rota de depuração.

16. **Placar único no servidor (M09).** O placar de Contra o Relógio é calculado só em `evaluate`; durante a partida o cliente mostra a estimativa rotulada. O tick final, e não o relógio do navegador, decide o bônus.
17. **Crise reaproveita M02 (M08).** `CrisisRoomMode` herda evidências, vínculos, hipótese e procedimento; acrescenta líder (precisa estar em serviço), informes na ordem de `STATUS_STAGES` com fatos verificados, dois ticks de estabilidade com recaída sorteada e a confiança. O rack usa o vocabulário clássico (`down`/`degraded`).
18. **Sobrevivência com estado limitado (M10).** Ganchos novos no núcleo: `holds()` segura o tick durante o balanço e `guard_command()` só aceita continuar, encerrar ou abandonar nessa fase. Chamados fechados e incidentes restaurados são arquivados a cada fronteira depois de consolidar os contadores; 100 turnos ficam em ~256 KB de estado. Continuar é um comando explícito (`survival_continue`), não o botão de play.
19. **Dias úteis com relógio próprio (M05/M07).** Gancho `clock_origin`: cada dia começa às 08h00 na tela; `metric_tickets` mantém nos indicadores os chamados arquivados no fechamento. Todo valor monetário dos modos de gestão é BRL em centavos inteiros, separado do caixa clássico em US$.
20. **Prestadora herda a gestão (M07).** `ManagedServicesMode` é subclasse de `ITManagementMode`, cuja abertura e fechamento foram divididos em etapas (`_open_staff`, `_open_agenda`, `_after_close`); a receita tem chave estável por contrato e dia.
21. **Leitura atual para declarar (M06).** Uma queda só é declarada com a leitura mais recente do segmento, anormal e posterior à última mudança dele (`reading_outdated`), o que evita redeclarar uma área já reparada.
22. **Desafio diário sem classificação compartilhada (M12).** Edição pela data UTC do servidor; oficial única por dono e edição; slots desligados durante a tentativa; apenas "meus resultados". Testes de navegador fixam a data com `DAILY_FIXED_DATE` (ignorada em produção).
23. **Paradas exatas nos testes de navegador.** `/api/session/start?pause_at=` (fora de produção) faz o motor parar sozinho no tick pedido, e o laço do relógio termina quando deixa de ser a tarefa corrente, o que impede dois laços.
24. **Academia sobre os jogos validados (B05).** Três lições (`academy_triage`, `academy_diagnosis`, `academy_visit`) são subclasses dos modos de origem com plano fixo, um único nível, término antecipado e sem XP; o grupo `academy` aparece no catálogo. A lição do banco de dados mostra o diagnóstico no rack do gateway de API (cinco racks fixos, sem construção).
25. **Tempo restante do turno.** A projeção pública traz `shift_length`; a barra conta o dia útil (M05/M07) ou o turno (M10), não a campanha inteira.
26. **Correções de robustez da Q01.** O laço do relógio volta a conferir `is_running` depois de dormir (sem tick fantasma ao iniciar um jogo pausado); `SupportError` com `status` textual (estado do chamado) responde 409 com o estado como parâmetro, em vez de 500.

## Arquivos principais

- Backend: `app/engine/support/{constants,cases,metrics,run,commands}.py`, `app/engine/support/modes/{base,help_desk}.py`, `app/api/v1/support.py`, `app/api/deps.py`, `app/models/support_record.py`, `alembic/versions/a9c1d2e3f4b5_support_run_records.py`, integrações em `app/engine/simulator.py`, `app/api/v1/saves.py`, `app/api/router.py`.
- Frontend: `src/types/support.ts`, `src/store/useSupportStore.ts`, `src/utils/{supportCommands,supportLaunch}.ts`, `src/components/support/*`, `src/components/office/supportRoster.ts`, `src/hooks/useSupportSession.ts`, `src/i18n/supportStrings.ts` + `locales/{pt-BR,es}/support.ts`; ajustes em `App.tsx`, `TitleScreen.tsx`, `PauseMenuModal.tsx`, `Topbar.tsx`, `IsometricOffice.tsx`, `PathfindingEmployee.tsx`, `RosterDirector.tsx`, `behaviour/{lifeSim,tasks,officeLife,types}.ts`, `characters/animator.ts`, `utils/officeClock.ts`, `useSimulationHolds.ts`.
- Testes: `backend/tests/{test_support_core,test_help_desk,support_bot}.py`, caso novo em `test_hosted.py`; `frontend/src/components/support/support.test.ts`, `src/utils/supportCommands.test.ts`, `e2e/{help-desk,capture-help-desk,supportHelpers}.ts`, ajustes em `e2e/campaign.spec.ts` e `capture-screenshots.spec.ts`.

## Testes realizados (2026-12-21)

| Suíte | Resultado |
| --- | --- |
| Backend ruff + pip check + pytest + cobertura | 201 aprovados, cobertura 86,5% (núcleo de suporte 91%) |
| Frontend `tsc`, ESLint (`--max-warnings 0`) | aprovados |
| Vitest com cobertura e limiares da CI | 89 arquivos, 818 testes; linhas 85,6%, ramos 79,3% |
| Build de produção | aprovado (PWA, 45 entradas no precache) |
| E2E suíte completa (`npm run test:e2e`) | 37 aprovados, 4 ignorados, 0 falhas (15,4 min) |
| Captura `capture-help-desk.spec.ts` (EN e PT-BR) | 2 aprovados, 14 imagens inspecionadas |

## Revisão integrada de 22/12/2026

A revisão partiu de `0e98af6` e das capturas que ficaram incompletas. O primeiro ensaio terminou por falta de memória durante os meses simulados. O processo de captura agora libera as respostas HTTP e carrega saves reais gerados pelo servidor de teste. Nenhuma conta ou partida de uso pessoal participa dos ensaios.

A [auditoria Q01](../audits/reports/implementacoes/Q01/README.md) reúne os resultados desta revisão e distingue o que foi reproduzido localmente, o que foi conferido em Docker e o que ainda depende do ambiente de publicação.

Os relatórios de M05, M06, M07 e M10 estão anexados à galeria com 20 pares de imagens EN/PT-BR e quatro vídeos conferidos em `824fe3f`. O relógio de Sobrevivência mede 96 ticks por turno. O ensaio conferiu 240 minutos restantes ao meio-dia e 60 às 23h.

O [registro de E2E](../audits/reports/implementacoes/Q01/e2e.md) reúne 112 casos distintos em 36 arquivos, incluindo os sete opcionais. A repetição foi dividida em lotes por limite de memória. O backend alcançou 90,76% de cobertura. Com 74 testes novos, a cobertura de ramos do frontend subiu de 73,33% para 81,44% na cópia isolada e 81,33% na árvore de trabalho. A compilação gerou 46 entradas no precache. A PWA reabriu offline.

## Último ponto de continuidade

A árvore de trabalho contém os ajustes posteriores a `0e98af6`. Nenhuma publicação foi feita.
