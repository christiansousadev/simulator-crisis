# Registro de progresso da expansão

[Índice](README.md) · [Roteiro](roteiro.md) · [Validação](qualidade/validacao.md) · [Auditorias](../audits/reports/implementacoes/README.md)

Registro persistente da execução das entregas de `implementacoes/`. Atualizar a cada etapa relevante e antes de qualquer interrupção. Não substitui a verificação do código e do Git.

**Legenda** · `[ ]` Planejada · `[~]` Em implementação · `[T]` Em validação · `[X]` Validada · `[!]` Bloqueada

## Objetivo geral

Transformar o IncidentZero em **IncidentZero — IT Support & Operations Simulator**: dez jogos de suporte e operações, carreira até CTO e desafios diários sobre um núcleo de servidor compartilhado, preservando o jogo clássico (seis missões, modo livre, personalizados), os saves, os perfis, a PWA, a hospedagem por convite, o isolamento entre contas e a sala de servidores pronta com cinco racks, sem modo de construção.

## Situação atual

- Branch `feature/living-office-and-professional-polish`. Commits locais, sem push.
- Ambiente: Windows 11, Python 3.12.5 (`backend/.venv`), Node **22.15.0** (o protocolo pede 24.15+; o Node 24 não está instalado nesta máquina — o `nvm` local só tem 16/18/20/22. Testes e build passaram com 22.15; registrar como limitação até repetir em Node 24).
- Baseline antes da expansão (2026-12-21): backend 161 testes, ruff limpo; frontend `tsc` e Vitest aprovados.

## Entregas

| Estado | Entrega | Observação | Auditoria |
| --- | --- | --- | --- |
| [X] | P00 · Identidade e plano | Validada antes desta execução (commit `b9edb66` registra o trabalho local existente) | [P00](../audits/reports/implementacoes/P00/README.md) |
| [X] | B01 · Motor, API e persistência | Núcleo `backend/app/engine/support/`, rotas `/api/modes*` e `/api/support/*`, bloco `runtime_json.support` v1, migração `a9c1d2e3f4b5`. Validação local e hospedada em TestClient; Docker não executado | [B01](../audits/reports/implementacoes/B01/README.md) |
| [X] | B02 · Chamados, SLA e indicadores | Oito estados, prazos P1–P4, SLA/CSAT/TME/TMA/FCR/reabertura/backlog no servidor | [B02](../audits/reports/implementacoes/B02/README.md) |
| [X] | B03 · Equipe e animações | Validada no escopo de M01: energia/pausa/cobertura, atores e poses (ligação, escuta, digitação, alívio, chamar colega, café), movimento reduzido, vídeos 1×/5×, A/B de desempenho sem regressão demonstrada | [B03](../audits/reports/implementacoes/B03/README.md) |
| [T] | B05 · Menu e navegação | Catálogo, briefing, troca, resultado, histórico, continuar e slots de suporte validados (inclui 1366/390/800 px e ES); carreira entregue com M11 inicial (menu, pausa e catálogo); pendem desafio (M12) e Academia de suporte | [B05](../audits/reports/implementacoes/B05/README.md) |
| [X] | M13 · Clássico e Livre | Catálogo → seletor clássico, regra dos 720 ticks, restauração cruzada, 10 capturas EN/PT-BR | [M13](../audits/reports/implementacoes/M13/README.md) |
| [X] | M01 · Central de Suporte | Jogável; aceite backend, E2E, capturas EN/PT-BR, balanceamento observado | [M01](../audits/reports/implementacoes/M01/README.md) |
| [X] | M03 · Suporte Presencial | Visitas, estoque, reposição, cancelamento, rotas, maleta; 14 testes, E2E, capturas e vídeo | [M03](../audits/reports/implementacoes/M03/README.md) |
| [X] | B04 · Correlação e eventos | Correlação (investigações, vínculos, reteste, recusa, precisão/cobertura) e baralho de imprevistos (8 cartas elegíveis na Central, decisão com prazo e opção automática, contagens fechadas preservadas). Pendências registradas: lição da Academia, `open_investigation` na fila livre, contato em lote | [B04](../audits/reports/implementacoes/B04/README.md) |
| [X] | M02 · Investigação Técnica | Ondas, três cenários, coleta, hipótese, procedimento, recuperação, caso local; 12 testes, E2E, capturas EN/PT-BR e vídeo | [M02](../audits/reports/implementacoes/M02/README.md) |
| [X] | M11 · Carreira (inicial) | Estagiário → Analista N3 com os jogos reais; XP, marcos e recibo únicos no servidor; promoção animada e acessível; 13 testes + isolamento hospedado, E2E, capturas EN/PT-BR e vídeo | [M11](../audits/reports/implementacoes/M11/README.md) |
| [X] | M04 · Plantão Noturno | Servidor `1d91ce4`, cliente `6f48112`, roteiro de capturas corrigido em `b0c5f9f`; 19 testes, E2E 2/2, capturas EN/PT-BR, vídeos da virada e da manhã, espanhol inspecionado | [M04](../audits/reports/implementacoes/M04/README.md) |
| [X] | M09 · Contra o Relógio | Servidor `68f2edb`, cliente `d1cc7ea`; 16 testes + hospedado, E2E 2/2, placar 840 conferido em 5× e 2×→5×, capturas EN/PT-BR, vídeo, espanhol a 390 px | [M09](../audits/reports/implementacoes/M09/README.md) |
| [X] | M08 · Sala de Crise | Servidor `0b72e72`, cliente `b0c5f9f`; 18 testes, E2E 2/2, capturas EN/PT-BR, vídeo, espanhol a 390 px | [M08](../audits/reports/implementacoes/M08/README.md) |
| [~] | M10 · Sobrevivência | Servidor `029980a` (16 testes, 100 turnos medidos). **Pendente:** cliente, E2E, capturas, auditoria | — |
| [ ] | M05 · Gestão de TI | Depende de M01–M03 | — |
| [ ] | M07 · Empresa de Suporte | Depende de M05 | — |
| [ ] | M06 · Provedor de Internet | Depende de M01–M03 | — |
| [ ] | M11 · Carreira (completa) | Depende de M01–M10 | — |
| [ ] | M12 · Desafios Diários | Depende de M01, M02, M03, M09, M11 | — |
| [ ] | Q01 · Revisão integrada | Depende de todas | — |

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

## Problemas conhecidos

- Node 24 indisponível na máquina (ver acima).
- Docker/hospedagem real não executados nesta sessão.
- Galeria principal ainda sem as novas cenas (fazer junto da auditoria M01).

## Próxima ação

Concluir **M10 · Sobrevivência** (cliente: barra com turno, fichas e estabilidade; aba de operação com reforço, sobreaviso e passagem; balanço entre turnos; resultado; E2E; capturas `reserve`, `night-handoff`, `shift-summary`, `retirement`, `collapse`; vídeo `shift-change`). Depois: M05 → M07 → M06 → M11 completa → M12 → Q01.

## Pendências abertas

- B05 em validação: desafio diário (M12) e Academia de suporte.
- Node 24 indisponível na máquina; Docker e hospedagem real não executados nesta sessão.

## Último ponto de continuidade

2026-12-21 — M03 validado (commit seguinte a `8a3db5c`). Antes: commit `ee80c9a`: B01, B02, B03 (escopo M01), M13 e M01 validados localmente; B05 em validação. Suíte E2E completa: 37 aprovados, 4 ignorados (capturas opcionais). Lições: ao editar arquivos com Python no Windows usar `newline=""` para preservar LF; o host compartilha recursos com outros Chrome, então benchmarks variam ±6 FPS entre rodadas.
