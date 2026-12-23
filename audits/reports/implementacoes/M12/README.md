# Relatório de validação · M12 · Desafios Diários (`daily_challenge`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M01](../M01/README.md) · [M02](../M02/README.md) · [M03](../M03/README.md) · [M09](../M09/README.md) · [M11](../M11/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 22/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `741ca4f` (servidor), `3caa95e` (cliente), `632b12d` (paradas exatas nos testes de navegador) e o commit desta auditoria (montagem do painel na tela inicial); regras `daily` versão `1` |
| Ambiente | Windows 11, Python 3.12.5 (SQLite), Node 22.15.0, Chromium do Playwright, 1600 × 1000 e 390 × 844; data UTC fixada em 04/01/2026 nos testes de navegador (`DAILY_FIXED_DATE`, ignorada em produção) |
| Alterações | Servidor: `app/engine/support/daily.py` (regras puras: edição, pontos, liquidação, sequência, ordem de recordes), `daily_store.py` (reserva oficial, treino, liquidação única, “meus resultados”), `app/models/support_daily.py` + migração `c3d4e5f6a7b8`, variante `daily_challenge` em `POST /api/modes/start`, `GET /api/support/daily`, liquidação em `simulator._record_support_result`, slots recusados durante a tentativa (`daily_no_slots`). Cliente: `components/support/DailyPanels.tsx` (painel do dia e cartão de resultado), entrada no menu inicial e no catálogo, selo “Desafio diário” na barra, textos EN/PT-BR/ES (`i18n/dailyStrings.ts`, `locales/*/daily.ts`) |
| Compatibilidade | Tabelas novas e aditivas. Carreira, XP, recordes dos jogos avulsos e saves não mudam. Hospedado: cada conta tem banco próprio, então “meus resultados” nunca mistura contas |
| Fora do escopo | Classificação compartilhada entre contas: a especificação exige adesão expressa e um serviço comum, que esta versão não tem. O painel mostra apenas “meus resultados” (`board: "mine"`) |

## Regras implementadas

- **Edição** pela data UTC do servidor:
  - `(dias desde 01/01/2026) mod 4` escolhe a linha do calendário;
  - a semente é `AAAAMMDD`;
  - a dificuldade é sempre `standard`, sem eventos extras nem vantagens de carreira;
  - `challenge_id` = `AAAA-MM-DD-<missão>-v1`.

  | Linha | Missão | Jogo | Meta extra |
  | --- | --- | --- | --- |
  | 0 | Controle de fila | Central de Suporte | ≥ 5 fechamentos no primeiro contato |
  | 1 | Pista decisiva | Investigação Técnica | ≥ 2 hipóteses certas na primeira tentativa |
  | 2 | Visita certa | Suporte Presencial | ≥ 4 visitas resolvidas na primeira ida |
  | 3 | Sprint de atendimento | Contra o Relógio | todos os P1 dentro do prazo |
- **Tentativas:**
  - O primeiro início do dia reserva a tentativa oficial, uma por dono e edição (chave primária `(jogador, desafio)`).
  - Os inícios seguintes são treino.
  - Um clique duplo com o mesmo `request_id` abre uma só tentativa.
  - Uma partida começada antes da meia-noite UTC conta para o próprio dia.
  - Um `challenge_id` que não é o de hoje é recusado (`challenge_not_current`).
  - Jogo ou dificuldade diferentes também (`challenge_mismatch`).
  - O cliente não envia semente.
- **Pontos**, calculados uma vez no servidor a partir do estado final: `max(0, 100 × fechados no SLA + 25 × fechados atrasados + 200 × meta extra − 30 × reaberturas)`.
- **Vitória no desafio** exige vencer o jogo base e cumprir a meta extra.
- **Sequência:** datas UTC consecutivas com vitória oficial, terminando hoje ou ontem.
- **Recordes:** só comparam o mesmo jogo e a mesma versão de regras. A ordem é pontos, depois fechados no SLA, depois menos reaberturas, depois o tick final.
- **Sem slots:** salvar e carregar ficam desativados durante uma tentativa (`daily_no_slots`), o que impede repetir a oficial a partir de um save. Recarregar a página continua a mesma partida pelo servidor.
- **Sem XP:** desafios não pagam carreira nem alteram missões.

## Critérios de aceite

| Dado | Teste (`backend/tests/test_daily_challenge.py`) | Resultado |
| --- | --- | --- |
| Calendário de 01/01/2026 em diante | `test_the_calendar_rotates_four_missions_from_2026_01_01_with_the_date_as_seed` | rodízio de quatro missões, semente = data · aprovado |
| Exemplo de pontos da especificação | `test_the_points_example_of_the_spec` | 12 no SLA (um deles reaberto uma vez), 2 atrasados e meta extra = 1.420 · aprovado |
| Cada edição de referência | `test_each_reference_edition_can_be_won_with_its_extra_goal` (4 casos) | a estratégia de referência vence o jogo e a meta extra · aprovado |
| Duas contas no mesmo dia | `test_two_accounts_get_the_same_day_and_separate_histories` | mesma edição e históricos separados · aprovado |
| Clique duplo | `test_a_double_click_opens_one_attempt_and_slots_stay_untouched` | uma tentativa; slots intocados · aprovado |
| Virada da meia-noite | `test_an_attempt_started_before_midnight_counts_for_its_own_day` | a tentativa conta para o dia do início · aprovado |
| Vitória base sem a meta | `test_a_base_win_without_the_extra_goal_is_not_a_challenge_win_and_practice_changes_nothing` | não vence o desafio; o treino não muda a oficial · aprovado |
| Liquidação única | `test_the_result_is_settled_once_and_never_taken_from_the_client` | pontos do servidor, uma liquidação · aprovado |
| Recordes | `test_records_compare_only_the_same_mode_and_rules_version` | só o mesmo jogo e versão · aprovado |
| Recusas | `test_a_wrong_mode_or_a_missing_edition_is_refused` | `challenge_mismatch` e `challenge_not_current` · aprovado |

Edição usada no navegador: 04/01/2026, linha 3, Contra o Relógio, semente 20260104. Partida de referência (`frontend/e2e/fixtures/daily-2026-01-04.json`): vitória base, P1 no prazo, 12 fechados no SLA, nenhum atraso e nenhuma reabertura, total de **1.400 pontos** (`12 × 100 + 200`). O cartão da tela mostra o mesmo valor.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 378 aprovados (13 da M12) |
| `frontend/` · `tsc`, `eslint --max-warnings 0`, `vitest run` | aprovados; 841 testes (paridade dos textos do desafio) |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test support-daily` | ver abaixo |

**Defeito encontrado no navegador:** a primeira execução falhou porque o painel estava montado só dentro da partida de suporte, e por isso não existia na tela inicial. Ele passou para junto da carreira em `App.tsx`, que o monta em qualquer tela (commit `8c555e8`). A segunda execução: **5 aprovados** (17,9 min, junto com a Academia).

O teste de navegador cobre:

- o painel aberto pelo menu inicial (edição, disponibilidade e sequência);
- o início da tentativa oficial;
- a recusa de save com 409;
- uma recarga no meio da partida, que retoma a mesma partida;
- o resultado com 1.400 pontos;
- uma partida de treino;
- “meus resultados” com uma oficial e um treino.

Roda em EN e em PT-BR, mais o painel em espanhol a 390 px.

## Evidências visuais

| Cena (1600 × 1000, edição de 04/01/2026) | Inglês | Português |
| --- | --- | --- |
| `daily-briefing`: edição, jogo, meta extra, semente, troca às 00h00 UTC e no horário local, tentativa oficial disponível | [daily-briefing.png](../../../../docs/screenshots/modos/daily_challenge/daily-briefing.png) | [daily-briefing-pt.png](../../../../docs/screenshots/modos/daily_challenge/daily-briefing-pt.png) |
| `official-run`: 08h50 da tentativa oficial, selo “Desafio diário” na barra | [official-run.png](../../../../docs/screenshots/modos/daily_challenge/official-run.png) | [official-run-pt.png](../../../../docs/screenshots/modos/daily_challenge/official-run-pt.png) |
| `daily-result`: placar de Contra o Relógio (880) e, separado, o desafio (1.400 = 12 × 100 + 200), jogo base e meta extra cumpridos | [daily-result.png](../../../../docs/screenshots/modos/daily_challenge/daily-result.png) | [daily-result-pt.png](../../../../docs/screenshots/modos/daily_challenge/daily-result-pt.png) |
| `practice-history`: oficial usada, sequência de 1 dia, “meus resultados” com a oficial e o treino | [practice-history.png](../../../../docs/screenshots/modos/daily_challenge/practice-history.png) | [practice-history-pt.png](../../../../docs/screenshots/modos/daily_challenge/practice-history-pt.png) |

Vídeo: [official-resume.webm](evidencias/official-resume.webm). Mostra a tentativa oficial aberta pelo menu, a recarga da página no meio da partida, a continuação da mesma partida e o resultado. Espanhol inspecionado a 390 × 844 (“Cerrar todos los P1…”).

## Parecer

**Validada localmente.** O desafio do dia é decidido e liquidado só no servidor. A tentativa oficial é única por dono e edição, o treino é separado, a sequência e “meus resultados” ficam por conta, e nada disso toca carreira, XP ou slots. A classificação compartilhada fica fora desta versão por exigir adesão expressa.

## Revalidação do cliente · 22/12/2026

O Codex revisou o painel do dia sobre a base `0e98af6`. A lista do cliente exibia oito linhas e deixava de mostrar a tentativa oficial depois de vários treinos. O [painel diário](../../../../frontend/src/components/support/DailyPanels.tsx) agora acrescenta `official_attempt` da edição atual quando seu `run_id` está ausente das oito linhas recentes. Com duas partidas de treino, a tentativa oficial aparece uma vez. Com 30 treinos, o painel mantém as oito linhas recentes e acrescenta uma linha oficial, inclusive quando o resultado foi uma derrota.

O [aviso de perda da tentativa](../../../../frontend/src/components/support/OfficialAttemptWarning.tsx) informa que a confirmação encerra a tentativa oficial e que só será possível repetir a edição como treino. Ele acompanha as confirmações de abandono, de troca pelo catálogo, de carreira, de abertura do clássico ou personalizado e de troca para outro desafio. O aviso usa a telemetria da partida ativa e o identificador da sessão a substituir. Treino, partida encerrada e conflito referente a outra sessão não exibem esse aviso.

Em `frontend/`, `node node_modules/vitest/vitest.mjs run --maxWorkers=1 src/components/support/DailyPanels.test.tsx` aprovou [nove testes](../../../../frontend/src/components/support/DailyPanels.test.tsx) em jsdom. O recorte cobre o aviso em inglês, PT-BR e espanhol, cancelamento ao escolher o clássico, troca confirmada, retomada, bloqueio de slots e consulta da tentativa oficial após dois e 30 treinos. O ESLint passou nos dez arquivos modificados com `--max-warnings=0`. A confirmação pelo clássico foi testada com o diálogo real em jsdom. A integração do aviso nas demais telas foi conferida no código.

## Revalidação do servidor · 22/12/2026

A partida informa `daily_kind` desde a abertura e também na retomada. A reserva, o encerramento da tentativa substituída e o snapshot da nova sessão são gravados juntos. No local, cada perfil possui sua tentativa oficial. No hospedado, cada conta possui uma reserva por edição em seu próprio banco.

| Verificação | Resultado observado |
| --- | --- |
| [`test_hosted.py`](../../../../backend/tests/test_hosted.py), duas contas no cliente FastAPI | Trocar de empresa na primeira conta preservou a tentativa oficial e iniciou treino. A segunda conta recebeu histórico vazio e uma tentativa oficial independente. |
| [`test_daily_challenge.py`](../../../../backend/tests/test_daily_challenge.py), falha injetada após a reserva | O proprietário anterior continuou na mesma partida oficial após reiniciar o motor. A nova tentativa permaneceu disponível para o outro perfil. |
| Retorno ao clássico | A tentativa oficial recebeu `abandoned`, sem novo direito naquele dia e sem recorde. |
| 64 vitórias oficiais consecutivas e 61 reservas de treino em dados de teste | O histórico trouxe 30 linhas. A oficial da edição permaneceu visível, a sequência foi de 64 dias e o melhor resultado teve 163 pontos. Apenas vitórias oficiais alimentam a sequência e os recordes. |

Casos incluídos na [execução conjunta de B01](../B01/README.md) de 174 testes do servidor. O placar permanece privado (`board=mine`).
