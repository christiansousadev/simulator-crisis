# Relatório de validação · B01 · Motor, API e persistência

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada no escopo local** (hospedagem real em Docker não executada) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, base `b9edb66` + alterações desta entrega (commit local seguinte) |
| Ambiente | Windows 11 Pro, Python 3.12.5 (`backend/.venv`), SQLite temporário por execução, Node 22.15.0, Chromium do Playwright 1.63 |
| Alterações | Núcleo `backend/app/engine/support/` (`constants`, `cases`, `metrics`, `run`, `commands`, `modes/base`, `modes/__init__`), rotas `backend/app/api/v1/support.py`, dependência `backend/app/api/deps.py::require_classic`, modelo `support_run_records` + migração `a9c1d2e3f4b5`, integração em `simulator.py` (laço, snapshot, restauração, início e comandos atômicos) e `saves.py` |
| Compatibilidade | Saves clássicos sem bloco `support` continuam válidos (ausência = clássico); `GameSession.schema_version` inalterado; bloco `runtime_json.support.version = 1` independente; migração apenas aditiva |
| Fora do escopo | Variantes `career` e `daily_challenge` (M11/M12) respondem 422 `variant_unavailable` até suas entregas; implantação real por convite em Docker |

## Decisões técnicas

1. **Um único laço por sessão.** `SimulationEngine._run_loop` dorme `tick_rate_seconds × 6` quando há suporte (6 s, 3 s e 1,2 s em 1×/2×/5×) e chama `_advance_support()`; o tick clássico (`_update_simulation_tick`) não roda, então tráfego, finanças e falhas clássicas ficam congelados. `current_tick` espelha o tick do suporte para que pausa, velocidade e saves continuem iguais.
2. **Ordem do tick (B01 §3)** em `SupportRun.advance`: contabiliza o intervalo anterior (energia e trabalho), conclui tarefas vencidas em ordem `(tick, task_id)`, processa respostas e confirmações agendadas em ordem `(tick, seq)`, aplica regras do modo, emite chegadas, recalcula violações e avalia o encerramento. Uma ação de 3 ticks iniciada em 8 termina em 11; no tick 96 as confirmações de 96 entram antes do resultado.
3. **Revisão.** `revision` sobe uma vez por **comando aceito** e na restauração de slot (para valor acima do que a tela anterior viu). O avanço do relógio não incrementa a revisão: isso evita que cliques legítimos em 5× sejam recusados a cada 1,2 s. A mudança de estado pelo relógio é protegida pela validação de domínio (agente ocupado, estado do chamado). Ajuste justificado em relação ao texto “toda mutação aceita”, interpretado como decisão aceita.
4. **Comandos atômicos.** `support_command` usa `_atomic_action`: o estado inteiro (incluindo `support` e o gerador) é copiado antes; qualquer exceção (erro de domínio ou falha de gravação) restaura tudo. Recibo e snapshot são gravados na mesma transação.
5. **Idempotência.** Recibos por `command_id` com hash de `(ação, carga, revisão esperada)`; repetição idêntica devolve o recibo original mesmo após a revisão avançar; mesmo ID com conteúdo diferente → 409 `command_conflict`; revisão obsoleta → 409 `stale_revision`; carga malformada ou campo extra → 422. Até 400 recibos são mantidos no bloco.
6. **Início.** `POST /api/modes/start` com `request_id`: repetição idêntica devolve a mesma partida (`replayed: true`); conteúdo diferente → 409. Sessão ativa (clássica com tick > 0 ou suporte não finalizado) exige `replace_run_id` igual ao `run_id` observado, senão 409 `active_session` com os dados para a confirmação na interface. A partida nasce pausada em `tick = 0`.
7. **Isolamento do clássico.** `require_classic` nas rotas mutáveis de `incidents`, `mitigations`, `services`, `staff`, `upgrades`, `dilemmas`, `infrastructure` e `tutorial` (409 `support_mode_active`). `POST /api/session/reset` limpa `support`.
8. **Sem vazamento.** A projeção pública omite `case_id`, `priority_effective` privada (substituída por `impact` quando conhecido), chegadas futuras e solução correta. Conta diferente ou `run_id` errado → 409 `run_not_active`, sem revelar a existência de outra partida.
9. **Persistência permanente.** `support_run_records` (PK = `run_id`) grava o resultado uma única vez, fora dos slots, com regras, semente, dificuldade, indicadores e o registro de decisões (sem dados pessoais).

## Critérios de aceite

| Critério da ficha | Teste ou passos | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Partida mínima do início ao resultado | `test_help_desk.py::test_each_difficulty_has_a_winning_and_a_losing_line` | vitória e derrota por nível | 3 vitórias e 3 derrotas | aprovado |
| Restauração no meio de uma pergunta | `test_support_core.py::test_question_reply_after_one_tick_and_restore_mid_question` | mesmo estado que a execução contínua | blocos idênticos | aprovado |
| Duas abas em pausa | `e2e/help-desk.spec.ts` (segunda aba recebe a resposta publicada em pausa) | atualização sem tick | histórico atualizado na 2ª aba | aprovado |
| Ordem atrasada rejeitada | `test_receipts_revision_and_rejections_without_cost` e E2E | 409 sem alterar estado | 409 `stale_revision`, revisão igual | aprovado |
| Falha de persistência com rollback de fila, RNG e saldo | `test_persistence_failure_rolls_back_queue_and_rng` (falha injetada em `_merge_snapshot`) | bloco idêntico ao anterior | idêntico | aprovado |
| Execução contínua × retomada após reinício | `test_engine_restart_resumes_the_support_game_and_records_once` | mesmo bloco e tick | iguais; resultado gravado uma vez | aprovado |
| Clássico → suporte → slot clássico | `test_classic_integration.py::test_classic_slot_restores_after_a_support_game_without_queue` | mesmo `run_id`, tick, dificuldade, saldo, sem fila, 5 serviços | conforme | aprovado |
| Slot de suporte e bloco corrompido | `test_api_start_commands_saves_and_classic_isolation` | slot listado, carga 409, partida atual intacta | conforme | aprovado |
| Duas contas hospedadas com mesmo `player_id` | `test_hosted.py::test_support_games_are_isolated_per_account` | estados, recordes e comandos independentes | conforme | aprovado |
| Mesma semente e decisões reproduzem o resultado | `test_same_seed_and_decisions_reproduce_the_game` | blocos iguais (sem IDs externos) | iguais | aprovado |

## Execuções

| Pasta e comando | Ambiente | Resultado | Conclusão |
| --- | --- | --- | --- |
| `backend/` · `python -m ruff check .` | local | sem apontamentos | aprovado |
| `backend/` · `python -m pytest tests -p no:cacheprovider -q --cov=app` | local, banco temporário do `conftest.py` | 201 aprovados (161 anteriores + 40 novos), cobertura total 86% | aprovado |
| `frontend/` · `npx playwright test help-desk campaign` | servidores descartáveis 25179/28031 | 6 aprovados | aprovado |

Testes impedidos: implantação Docker e `check-hosted.mjs` com certificados temporários (o mecanismo Docker não respondeu na sessão anterior e não foi reexecutado). O isolamento hospedado foi validado com `create_hosted()` real em `TestClient`, incluindo cookies, binding e dispatcher por conta.

## Evidências visuais e documentação

Entrega de base sem tela própria; as telas que a utilizam estão em [M01](../M01/README.md) e [B05](../B05/README.md). A [arquitetura](../../../../ARCHITECTURE.md) descreve o motor e o [histórico](../../../../CHANGELOG.md) registra as mudanças.

## Parecer

**Validada localmente.** O contrato de motor, API, comandos, persistência, migração e isolamento funciona com testes de integração e navegador. Pendente para a liberação hospedada: repetir a homologação Docker por convite em ambiente descartável (Q01).

## Revalidação do servidor · 22/12/2026

A janela de 400 recibos no snapshot podia deixar de reconhecer um comando aceito após muitas decisões. Restaurar duas vezes o mesmo slot passando pelo modo clássico também permitia reutilizar uma revisão. A migração aditiva `d4e5f6a7b8c9` cria `support_command_receipts` e mantém as revisões reservadas fora dos slots, no banco do proprietário. Cada partida identifica o perfil, o comando e a revisão. Os recibos já descartados antes da atualização não podem ser recriados.

| Verificação | Resultado observado |
| --- | --- |
| [`test_support_core.py`](../../../../backend/tests/test_support_core.py) com limite reduzido para um recibo | Depois da remoção do primeiro recibo da memória e reinício do motor, a API devolveu o recibo original. Reutilizar o ID com conteúdo diferente retornou 409. |
| Restaurar o mesmo slot duas vezes após trocar para o modo clássico | A segunda revisão foi maior que a primeira e ambas maiores que 4. A decisão descartada e a ordem atrasada receberam 409. A prioridade restaurada permaneceu P3. |
| [`test_migrations.py`](../../../../backend/tests/test_migrations.py) em SQLite descartável | O banco novo recebeu as tabelas. No banco em `c3d4e5f6a7b8` com reserva diária prévia, a atualização preservou `run_id=original` e criou a tabela de recibos vazia. |
| Leitura de partidas salvas | O servidor valida perfil, partida, tick e dificuldade do slot e rejeita referências inválidas. O relógio do resumo usa a hora de início do modo. |

Execução conjunta de B01, B02, M11 e M12 em Windows, Python 3.12.5, sobre a base `0e98af6` com alterações locais. O [comando direcionado](../../../../docs/TESTING.md#support-engine-career-and-daily-regression-checks) com `--basetemp` exclusivo aprovou **174 testes em 35,14 s**. O Ruff passou nos arquivos Python verificados desta revisão. A execução cobre o servidor e o cliente de testes do FastAPI. Acompanhe a validação integrada de Q01 no [índice das auditorias](../README.md).
