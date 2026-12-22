# Relatório de validação · M10 · Sobrevivência (`survival`)

[Auditorias da expansão](../README.md) · [Especificação M10](../../../../implementacoes/modos/10-sobrevivencia.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [M04](../M04/README.md) · [M08](../M08/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 22/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `029980a` (servidor), `b67ead6` (cliente) e `fa8e447` (resultado sem placar de crise nem indicadores por turno); regras `survival` versão `1.0.0`, roteiro `sv-1` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/survival.py` (herda `CrisisRoomMode`). Ganchos novos no núcleo: `holds()` segura o tick durante o balanço e `guard_command()` limita as ações nessa fase. O líder de crise precisa estar em serviço, regra que também vale para a M08. Cliente: `components/support/SurvivalPanels.tsx` (barra de turno, fichas, estabilidade e lotação; aba “Operação” com reforço, sobreaviso, variações e passagem; balanço entre turnos; recorde), cartões de crise reaproveitados, troca de equipe no escritório em `office/supportRoster.ts`, textos EN/PT-BR/ES |
| Compatibilidade | Fila e tempos de M01, ciclo técnico de M02, sobreaviso de M04 (compacto) e coordenação de M08 sem cópia de regras. Os finais próprios desses modos e a confiança da M08 ficam desligados. Clássico e demais jogos inalterados |
| Fora do escopo | Classificação entre jogadores (M12; a chave fica em `result.summary.ranking_key`). O gesto de “apontar para o monitor” na troca virou: a equipe que sai caminha até a saída e a que entra lê a passagem nas mesas |

## Regras implementadas

- Partida sem fim automático. Turnos de 96 ticks com três equipes: dia às 08h (2 N1, 2 N2 líderes, 1 N3), tarde às 16h (a mesma composição) e madrugada às 00h (N1, N2 líder e N3 de sobreaviso remoto, com espera e cota de acionamentos da M04). O registro de cada pessoa é preservado entre os turnos.
- Por turno `s`, quatro ondas nos ticks locais 0, 22, 46 e 72, com `min(teto, inicial + floor((s − 1)/2))` casos de M01 sem repetição dentro da onda. Há uma crise no tick 12 e, a partir do turno da tabela (5, 3 e 2), outra no tick 60. Cada crise traz P1, P2 e P3, percorrendo os quatro serviços de M08 em rodízio a partir de `srv-auth`. Serviço ocupado é pulado; se todos estiverem ocupados, há saturação com −10 uma única vez. Na madrugada, um aviso sai 4 ticks antes de cada crise.
- Fichas 3, 2 e 1: `survival_call_reserve` traz um N2 sem liderança no tick seguinte, que aceita trabalho por 12 ticks e depois termina o que estiver fazendo. Repõe uma ficha por turno sem novo atraso de SLA, até três.
- Passagem: abre no tick local 84 com `handoff_shift` validado contra a equipe seguinte (nível visível, ação compatível, retomada entre `96 × s` e `96 × s + 12`, sem passar do prazo original).
- Fronteira, nesta ordem:
  1. débitos (passagem incompleta: −5);
  2. troca de equipe, em que as tarefas passam a um substituto compatível pelo tempo restante ou ficam suspensas até haver alguém habilitado, com o SLA correndo;
  3. bônus de +5 por turno limpo;
  4. balanço que segura o relógio.

  A tela mostra o balanço, e `survival_continue` abre o próximo turno.
- Estabilidade de 0 a 100, com débito único por ID e motivo:

  | Evento | Débito |
  | --- | ---: |
  | Atraso de SLA de P1 | −8 |
  | Atraso de SLA de P2 | −4 |
  | Atraso de SLA de P3/P4 | −2 |
  | Primeiro informe atrasado | −5 |
  | Restauração atrasada | −10 |
  | Saturação | −10 |
  | Passagem incompleta | −5 |

  Há derrota com estabilidade zero ou com mais chamados abertos que o limite (24, 20 ou 16) depois do tick.
- Encerramento voluntário (`survival_retire`) só em balanço, com estabilidade positiva, sem P1 aberto e sem crise ativa. Pontos = `500 × turnos + 10 × fechados no SLA + 50 × crises no prazo + estabilidade`.
- Estado limitado: a cada fronteira, os chamados fechados e os incidentes restaurados são arquivados depois de consolidar os contadores, e os registros de decisões ficam nos 400 mais recentes. A visão pública mantém 30 eventos e 7 balanços.

## Critérios de aceite (semente 1010)

| Dado | Teste (`backend/tests/test_support_survival.py`) | Resultado |
| --- | --- | --- |
| `standard` no terceiro turno | `test_third_standard_shift_has_sixteen_common_cases_and_two_crises` | 16 casos comuns e 6 relatos de duas crises · aprovado |
| Quatro serviços em crise e mais uma | `test_a_fifth_crisis_with_every_service_busy_costs_10_once_and_is_not_created` | −10 uma vez, sem quinta crise · aprovado |
| Última ficha em duas abas | `test_the_last_token_called_from_two_tabs_brings_one_reserve` | uma convocação, `stale_revision` na outra, saldo zero · aprovado |
| Tarefa de 4 ticks iniciada em 94 | `test_a_task_started_at_94_is_handed_over_ends_at_98_and_confirms_at_99` | o N2 da tarde conclui em 98, confirmação em 99; reforço que chegou em 90 aceita trabalho até 101 · aprovado |
| Limite de fila 20 | `test_queue_limit_equal_keeps_playing_and_one_more_collapses` | 20 continua; 21 encerra com `{queue, 32, 21, 20}` · aprovado |
| Estabilidade 5 e passagem incompleta | `test_an_incomplete_handoff_at_stability_5_collapses_before_the_bonus` | débito leva a zero e encerra antes do bônus, sem contar o turno · aprovado |
| Balanço salvo com P1 pendente | `test_a_saved_summary_with_a_p1_open_cannot_retire_and_keeps_everything` | `retire_blocked`, fichas e P1 mantidos; comandos comuns recusados; relógio parado · aprovado |
| Encerrar após turno completo | `test_retiring_after_a_clean_shift_settles_once_without_a_next_wave` | resultado único, nenhuma onda nova, placar conferido · aprovado |
| 100 turnos | `test_a_hundred_shifts_keep_a_bounded_state_and_no_automatic_victory` | tick 9600 sem vitória automática; eventos ≤ 30, balanços ≤ 7, estado < 600 KB · aprovado |
| Restauração na madrugada | `test_a_restore_mid_night_replays_identically` | contadores e estabilidade idênticos · aprovado |
| Exemplo de placar | `test_score_example_of_the_spec` | 3 turnos, 40 no SLA, 4 crises, estabilidade 75 = 2.175 · aprovado |
| Isolamento entre contas | coberto pelos testes hospedados comuns (`test_hosted.py`) | aprovado |

### Curva de estabilidade e medições

| Dificuldade · sementes 1010 e 7 | 15 turnos com a estratégia de referência | Ignorando a fila comum |
| --- | --- | --- |
| Estagiário | 100 em todos os balanços | colapso por lotação no turno 3 |
| Padrão | 100 → 92 → 97 → 100, ciclo de 3 turnos (P1 noturno) | colapso por lotação no turno 1 |
| Caos | 100, 100, 84, 89, 94, 78, 83, 88, 72, 77, 82, 66, 71, 76, 60 | colapso por lotação no turno 1 |

| Turno | Tick | Tempo acumulado | Estado ativo | Visão pública |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 96 | 0,0 s | 64 KB | 13 KB |
| 10 | 960 | 0,2 s | 248 KB | 18 KB |
| 100 | 9.600 | 2,3 s | 256 KB | 19 KB |

Mediana de 0,16 ms por tick (estratégia + avanço) no turno 100. O estado se estabiliza depois do arquivamento: não cresce com os turnos já encerrados.

Recálculo da referência das capturas (padrão, `frontend/e2e/fixtures/survival-1010-standard.json`): dois turnos (1.000) + 29 fechados no SLA (290) + 2 crises no prazo (100) + estabilidade 98 = **1.488**, igual ao servidor e à tela.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 325 aprovados no commit do servidor (16 de M10); 364 após M05–M07 |
| `frontend/` · `tsc`, `eslint --max-warnings 0`, `vitest run` | aprovados; 840 testes (2 de M10: quem aparece na troca e textos nas três línguas) |
| `frontend/` · `npx playwright test support-survival` | 3 aprovados (8,5 min): reforço pelo painel, balanço salvo e retomado, encerramento e colapso |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test capture-survival` | 3 aprovados (EN, PT-BR, espanhol a 390 px) |

## Evidências visuais

| Cena (1600 × 1000, semente 1010) | Inglês | Português |
| --- | --- | --- |
| `reserve`: 12h00, última ficha disponível, fila com N2 ocupado | [reserve.png](../../../../docs/screenshots/modos/survival/reserve.png) | [reserve-pt.png](../../../../docs/screenshots/modos/survival/reserve-pt.png) |
| `night-handoff`: 23h00, passagem para a madrugada completa, com uma pendência e o prazo original | [night-handoff.png](../../../../docs/screenshots/modos/survival/night-handoff.png) | [night-handoff-pt.png](../../../../docs/screenshots/modos/survival/night-handoff-pt.png) |
| `shift-summary`: 00h00, balanço do turno 2, elegível para encerrar, com estabilidade e placar em jogo | [shift-summary.png](../../../../docs/screenshots/modos/survival/shift-summary.png) | [shift-summary-pt.png](../../../../docs/screenshots/modos/survival/shift-summary-pt.png) |
| `retirement`: vitória voluntária e parcelas (1.000 + 290 + 100 + 98) | [retirement.png](../../../../docs/screenshots/modos/survival/retirement.png) | [retirement-pt.png](../../../../docs/screenshots/modos/survival/retirement-pt.png) |
| `collapse`: caos, derrota por lotação, “20 chamados abertos, acima do limite de 16” | [collapse.png](../../../../docs/screenshots/modos/survival/collapse.png) | [collapse-pt.png](../../../../docs/screenshots/modos/survival/collapse-pt.png) |

Vídeo: [shift-change.webm](evidencias/shift-change.webm). Das 09h30 às 16h15: o reforço chega pela recepção, o balanço das 16h segura o relógio, a equipe da manhã sai pela entrada, a da tarde chega e o turno 2 é retomado. Espanhol verificado a 390 × 844 (“Refuerzo N2”) e pelo teste de textos.

## Observações e correções encontradas na validação

- Na primeira rodada de balanceamento, o líder de uma crise podia ser designado entre pessoas de outra equipe, já de folga. A regra passou a exigir líder em serviço, também na M08.
- A onda do tick local 0 dos turnos seguintes não aparecia, porque era gerada depois de processadas as chegadas do tick. Agora as chegadas são emitidas no momento de continuar.
- A primeira captura do encerramento mostrava o placar da Sala de Crise com “NaN” e indicadores só do último turno. O resultado agora exibe apenas o recorde da Sobrevivência e uma nota sobre os indicadores por turno.
- Continuar o turno é um comando explícito (`survival_continue`), e não o botão de play. Assim o servidor sabe quando gerar a próxima escala.

## Parecer

**Validada localmente.** A operação de 24 horas compõe as regras de M01, M02, M04 e M08 com equipes em rodízio, reforço, passagem com transferência de tarefas, balanço, estabilidade, lotação e encerramento voluntário. O estado ativo fica limitado em partidas de 100 turnos e tudo aparece na barra, na aba Operação e no escritório nas três línguas.
