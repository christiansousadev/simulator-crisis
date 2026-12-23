# Relatório de validação · M13 · Clássico e Livre (`classic`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [B01](../B01/README.md) · [B05](../B05/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisões | Antes: `b9edb66`. Depois: commit local desta entrega |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright 1.63 |
| Alterações | Entrada `classic` em `GET /api/modes` (capacidades `campaign`, `sandbox`, `custom`); `classic` nunca é aceito em `POST /api/modes/start` (404); catálogo leva ao `ScenarioSelectModal` existente; `data-testid="open-builder"` no botão do editor; `campaign.spec.ts` e `capture-screenshots.spec.ts` entram pelo catálogo |
| Compatibilidade | Nenhuma migração obrigatória de saves clássicos: ausência de `runtime_json.support` = clássico. `SCENARIO_REGISTRY`, `DIFFICULTY_PRESETS`, relógio de 1 hora por tick, finanças em US$ e `_evaluate_session_status` inalterados |
| Fora do escopo | Nenhuma mudança de balanceamento clássico |

## Critérios de aceite

| Dado | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Perfil novo e catálogo completo | `test_classic_integration.py::test_catalog_lists_classic_entry_and_six_missions_for_a_new_profile`; `campaign.spec.ts` | 6 missões + livre (7 `chapter-*`), capítulo 6 bloqueado, 1ª disponível, editor separado | conforme | aprovado |
| Black Friday em `intern` | `test_black_friday_intern_starts_at_tick_zero_with_intern_budget`; captura `classic-briefing` (tick lido = 0 após 2,2 s com briefing aberto) | tick 0, US$ 320.000, relógio parado | conforme | aprovado |
| Livre: 720 com SLA 98,99% e 721 com 99% | `test_free_mode_needs_720_ticks_and_99_percent` | segue; vence | conforme | aprovado |
| Personalizado de 800 ticks | `test_long_custom_scenario_keeps_running_past_720` | continua em 720 e 721 | conforme | aprovado |
| Evento personalizado já disparado não se repete na retomada | testes existentes `test_custom_scenario_injections.py` e `test_integrity.py::test_custom_restart_preserves_config…` | agenda preservada | aprovados na suíte completa | aprovado |
| Reset `sandbox` / repetir `custom` sem personalizado | `test_sandbox_and_custom_replay_requests_are_rejected_without_replacing` | 422 e 409, sessão mantida | conforme | aprovado |
| Slot clássico após uma partida de suporte | `test_classic_slot_restores_after_a_support_game_without_queue` | mesmo `run_id`, tick 6, `intern`, saldo, sem fila, pausado, 5 serviços | conforme | aprovado |
| Duas contas hospedadas, mesmo `player_id` | `test_hosted.py::test_two_accounts_and_restart` | dados próprios | aprovado | aprovado |
| Falência e vitória de cenário no mesmo tick | `test_bankruptcy_and_scenario_victory_on_the_same_tick_record_one_bankruptcy` | um registro `bankrupted` | conforme | aprovado |

Divergência registrada entre checklist e avaliação final: nenhuma nova; o resultado exibido continua sendo o emitido pelo motor.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest tests -p no:cacheprovider -q --cov=app --cov-fail-under=74` | 201 aprovados (inclui 7 de M13 e toda a regressão clássica) |
| `frontend/` · `npm run test:e2e` (suíte completa) | 37 aprovados, 4 ignorados (capturas opcionais), 0 falhas, 15,4 min |
| `frontend/` · `UPDATE_SCREENSHOTS=1 npx playwright test capture-classic` | 2 aprovados |

## Evidências visuais

| Cena | Inglês | Português |
| --- | --- | --- |
| `chapter-select` — perfil novo, seis missões, livre, bloqueios, editor separado | [chapter-select.png](../../../../docs/screenshots/modos/classic/chapter-select.png) | [chapter-select-pt.png](../../../../docs/screenshots/modos/classic/chapter-select-pt.png) |
| `classic-briefing` — Black Friday, `intern`, tick 0 | [classic-briefing.png](../../../../docs/screenshots/modos/classic/classic-briefing.png) | [classic-briefing-pt.png](../../../../docs/screenshots/modos/classic/classic-briefing-pt.png) |
| `sandbox-office` — livre `standard`, após o 1º tick, cinco racks | [sandbox-office.png](../../../../docs/screenshots/modos/classic/sandbox-office.png) | [sandbox-office-pt.png](../../../../docs/screenshots/modos/classic/sandbox-office-pt.png) |
| `custom-config` — 60 ticks, evento em `srv-auth` no tick 10 | [custom-config.png](../../../../docs/screenshots/modos/classic/custom-config.png) | [custom-config-pt.png](../../../../docs/screenshots/modos/classic/custom-config-pt.png) |
| `restored-checkpoint` — slot 2 Black Friday `intern`, pausado no tick gravado | [restored-checkpoint.png](../../../../docs/screenshots/modos/classic/restored-checkpoint.png) | [restored-checkpoint-pt.png](../../../../docs/screenshots/modos/classic/restored-checkpoint-pt.png) |

A troca clássico → suporte → clássico em vídeo foi substituída por teste de API e E2E (`help-desk.spec.ts` termina no modo livre com `support = null`), com o estado verificado pelo servidor.

## Parecer

**Validada localmente.** O clássico continua íntegro e acessível pelo novo catálogo, com saves antigos e novos coexistindo.

## Revalidação de troca de partida · 22/12/2026

Revisão do Codex sobre a base `0e98af6` com alterações locais. A análise encontrou um caminho de substituição sem confirmação na entrada do clássico e no teste de um cenário personalizado. Ambos agora usam [a mesma confirmação](../../../../frontend/src/components/modals/useConfirmReplacement.tsx) antes de iniciar outra partida. É possível percorrer os capítulos e editar a configuração sem alterar o jogo em curso. Cancelar preserva a partida. Se a telemetria recebida pelo cliente indicar outra partida ativa durante a escolha, a interface pede nova confirmação. Esta conferência depende do último estado conhecido pelo cliente.

- O seletor de cenários participa da pausa compartilhada. No carregamento de um slot, a revisão pode aumentar mesmo com retorno a um tick anterior.
- A fila de comandos do suporte descarta respostas e decisões pendentes de uma partida substituída pelo clássico. Os testes cobrem também a substituição por outro modo de suporte.
- Ao reproduzir `frontend/e2e/capture-classic.spec.ts`, confirmar a troca de Black Friday para o turno livre em `classic-replace-confirm`. Uma sessão inicial sem progresso continua diretamente para o briefing.

Os [61 testes focados de B05](../B05/README.md) passaram, incluindo o cancelamento da substituição, a retenção de pausa, as respostas concorrentes e as verificações do editor de cenários. A rodada de 21/12 acima identifica os testes e as imagens originais do clássico. Esta revalidação focada não incluiu a repetição dos testes de hospedagem nem uma nova gravação de vídeo.
