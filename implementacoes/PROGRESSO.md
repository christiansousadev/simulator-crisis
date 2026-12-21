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
| [T] | B03 · Equipe e animações | Regras de servidor validadas; atores e poses no escritório; evidências de vídeo e bench em produção | [B03](../audits/reports/implementacoes/B03/README.md) |
| [T] | B05 · Menu e navegação | Catálogo, briefing, confirmação de troca, resultado, histórico e continuar validados para M01; Academia de suporte, carreira e desafio dependem de M11/M12 | [B05](../audits/reports/implementacoes/B05/README.md) |
| [T] | M13 · Clássico e Livre | Entrada `classic` no catálogo, regressão da campanha; capturas e testes de restauração cruzada em andamento | [M13](../audits/reports/implementacoes/M13/README.md) |
| [T] | M01 · Central de Suporte | Jogável de ponta a ponta; aceite backend, E2E e capturas EN/PT-BR prontos | [M01](../audits/reports/implementacoes/M01/README.md) |
| [ ] | M03 · Suporte Presencial | Depende de M01 e B03 | — |
| [ ] | B04 · Correlação e eventos | Depende de M01 | — |
| [ ] | M02 · Investigação Técnica | Depende de M01 e B04 | — |
| [ ] | M11 · Carreira (inicial) | Depende de M01–M03 | — |
| [ ] | M04 · Plantão Noturno | Depende de M01–M03 | — |
| [ ] | M09 · Contra o Relógio | Depende de M01 | — |
| [ ] | M08 · Sala de Crise | Depende de M01, M02 | — |
| [ ] | M10 · Sobrevivência | Depende de M04, M08 | — |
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

## Arquivos principais

- Backend: `app/engine/support/{constants,cases,metrics,run,commands}.py`, `app/engine/support/modes/{base,help_desk}.py`, `app/api/v1/support.py`, `app/api/deps.py`, `app/models/support_record.py`, `alembic/versions/a9c1d2e3f4b5_support_run_records.py`, integrações em `app/engine/simulator.py`, `app/api/v1/saves.py`, `app/api/router.py`.
- Frontend: `src/types/support.ts`, `src/store/useSupportStore.ts`, `src/utils/{supportCommands,supportLaunch}.ts`, `src/components/support/*`, `src/components/office/supportRoster.ts`, `src/hooks/useSupportSession.ts`, `src/i18n/supportStrings.ts` + `locales/{pt-BR,es}/support.ts`; ajustes em `App.tsx`, `TitleScreen.tsx`, `PauseMenuModal.tsx`, `Topbar.tsx`, `IsometricOffice.tsx`, `PathfindingEmployee.tsx`, `RosterDirector.tsx`, `behaviour/{lifeSim,tasks,officeLife,types}.ts`, `characters/animator.ts`, `utils/officeClock.ts`, `useSimulationHolds.ts`.
- Testes: `backend/tests/{test_support_core,test_help_desk,support_bot}.py`, caso novo em `test_hosted.py`; `frontend/src/components/support/support.test.ts`, `src/utils/supportCommands.test.ts`, `e2e/{help-desk,capture-help-desk,supportHelpers}.ts`, ajustes em `e2e/campaign.spec.ts` e `capture-screenshots.spec.ts`.

## Testes realizados (2026-12-21)

| Suíte | Resultado |
| --- | --- |
| Backend ruff + pytest + cobertura | 194 aprovados, cobertura 86% |
| Frontend `tsc`, ESLint (`--max-warnings 0`) | aprovados |
| Vitest com cobertura e limiares da CI | 89 arquivos, 818 testes; linhas 85,6%, ramos 79,3% |
| Build de produção | aprovado (PWA, 45 entradas no precache) |
| E2E `help-desk.spec.ts` + `campaign.spec.ts` | 6 aprovados |
| Captura `capture-help-desk.spec.ts` (EN e PT-BR) | 2 aprovados, 14 imagens inspecionadas |

## Problemas conhecidos

- Node 24 indisponível na máquina (ver acima).
- Docker/hospedagem real não executados nesta sessão.
- Galeria principal ainda sem as novas cenas (fazer junto da auditoria M01).

## Próxima ação

Concluir as evidências de B03 (vídeo 1× e 5×, movimento reduzido, bench), as capturas e testes de M13, e então auditorias B01/B02/B03/B05/M13/M01, READMEs, ARCHITECTURE, CHANGELOG e commit. Em seguida M03.

## Último ponto de continuidade

2026-12-21 — núcleo de suporte e M01 implementados e jogáveis; suíte E2E completa em execução.
