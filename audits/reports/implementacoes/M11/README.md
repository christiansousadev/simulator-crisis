# Relatório de validação · M11 · Carreira em TI (`career`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [B05](../B05/README.md) · [M01](../M01/README.md) · [M02](../M02/README.md) · [M03](../M03/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

A carreira é uma trilha em duas entregas com um único relatório: a **carreira inicial** (Estagiário → Analista N3, 21/12/2026) e a **carreira completa** (até CTO, 22/12/2026), na seção final.

## Carreira inicial · 21/12/2026

### Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada (local)** — marco inicial |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`; servidor no commit `708d4a9`, cliente e documentação no commit seguinte; regras `career-1` |
| Ambiente | Windows 11, Python 3.12.5 (SQLite), Node 22.15.0 (o protocolo pede 24.15+; Node 24 não instalado), Chromium do Playwright, 1600 × 1000, 1366 × 768 e 390 × 844 |
| Alterações | Servidor: `app/engine/support/career.py` (regras puras), `career_store.py` (persistência), `app/models/support_career.py` + migração `b2c3d4e5f6a7`, liquidação em `simulator._record_support_result`, rotas em `app/api/v1/support.py`, gancho `career_facts` nos três modos, `SUPPORT_FIXTURE_SEED` em `core/config.py`. Cliente: `CareerModal.tsx`, `CareerReceipt.tsx` (recibo, promoção, sincronização), entrada no menu inicial, na pausa e no catálogo, recibo no resultado, tarefa `promotion` do escritório (`office/behaviour/tasks.ts`, `officeLife.celebratePromotion`), textos EN/PT-BR/ES (`careerStrings.ts`, `locales/*/career.ts`) |
| Compatibilidade | Tabelas novas e aditivas; saves, slots, `support_run_records`, salão da fama clássico (`career_records`) e XP individual dos engenheiros intocados. Partidas avulsas continuam iguais; `variant=career` deixou de responder `variant_unavailable`. Hospedado: cada conta tem banco próprio, então a chave é o perfil em uso dentro do banco da conta |
| Fora do escopo | Cargos de Especialista em Redes a CTO (dependem de M04–M10), captura `cto-retrospective`, aplicação visual das recompensas no personagem ou na maleta (hoje aparecem como itens no painel), Academia de suporte (B05), Docker e Node 24 |

### Regras implementadas

- **Escada** (`RANKS`): dez cargos com XP mínimo 0/100/200/300/400/500/700/800/1.000/1.100, missão de entrada e recompensas da ficha. O estagiário nasce ao abrir a apresentação da central (`POST /api/support/career/begin`, idempotente).
- **Missões** (`MISSIONS` + `REQUIREMENTS`): cada missão tem um ou mais requisitos “vencer o jogo X com a medida Y ≥ mínimo”, medidos no servidor:

| Missão | Requisito | Medida no servidor |
| --- | --- | --- |
| Técnico de Suporte | vencer `help_desk` | resultado `victory` |
| Analista N1 | vencer `help_desk` com ≥ 5 fechamentos de primeiro contato | numerador do FCR de B02 (`metrics.fcr.numerator`) |
| Analista N2 | vencer `field_support` com ≥ 3 visitas confirmadas de primeira | chamado fechado com uma única visita, de resultado `fixed` (`facts.first_time_visits`) |
| Analista N3 | vencer `technical_investigation` com ≥ 1 hipótese certa na 1ª tentativa | investigação com hipótese sustentada sem nenhuma hipótese errada antes (`facts.first_try_hypotheses`) |

- **XP** (`career-1`): vitória 100/125/150 em `intern`/`standard`/`chaos`; derrota concluída 20 XP uma vez por missão e dificuldade enquanto o cargo não muda; abandono, partida avulsa, desafio, treino e repetição de resultado 0. XP é cumulativo; promoção exige o XP do cargo e todos os requisitos; no máximo um cargo por resultado; o excedente fica.
- **Requisitos múltiplos**: um requisito cumprido fica guardado (`progress`) enquanto o jogador busca o outro; cada marco é registrado uma vez (`milestones`).
- **Início validado**: `variant=career` exige `mission_id` igual à missão atual e `mode_id` de um requisito pendente e disponível; recusa `seed`, `options` e `challenge_id` vindos do cliente. A semente é sorteada no servidor; `SUPPORT_FIXTURE_SEED=1111` fixa a semente para os testes de aceite e é ignorada com `ENVIRONMENT=production`. A projeção pública não mostra a semente de tentativas de carreira.
- **Liquidação**: dentro da mesma transação que grava `support_run_records`. Recibo com chave primária = `run_id` original; um segundo fim do mesmo jogo (outra aba, slot restaurado, reinício) encontra o recibo e não paga. Tentativa de uma missão que deixou de ser a atual (slot antigo restaurado depois da promoção) gera recibo com 0 XP e motivo `mission_outdated`. Versão da regra gravada no recibo.
- **Falha de gravação**: se a escrita falhar, resultado e recibo voltam juntos; `GET /api/support/career` encontra o jogo terminado sem registro e o liquida uma vez.
- **Reconexão**: o recibo fica `acknowledged=false` até a tela o mostrar. Promoção: a sobreposição reaparece ao reconectar e é confirmada em “Seguir para o próximo objetivo”. Sem promoção: a tela de resultado confirma ao exibir.
- **Bloqueio por versão**: sem jogo para o próximo requisito, `next_mission.available=false` e `blocked_reason=version_limit`; o painel explica, guarda o XP, não mostra botão de início e oferece treino no catálogo.
- **Interface**: Carreira no menu inicial, na pausa e no catálogo (mesmo progresso). Painel com crachá (cargo, XP, barra até a próxima promoção, tarefa concreta), missão (requisitos com estado, recompensa, nível com XP de vitória, nota de aprendizado), linha do tempo dos dez cargos, recompensas e histórico paginado. Fala curta da colega Rafa na primeira entrada de cada cargo, com Pular. Resultado da partida com o recibo (XP antes/depois, cada condição com o valor medido e o motivo quando não houve promoção) e “Tentar de novo” como nova tentativa legítima (após a promoção leva à carreira).
- **Animação**: entrega do crachá entre a líder e o jogador, aperto de mão e brilho; no escritório, a nova tarefa `promotion` reúne até quatro colegas livres no espaço de reunião para uma rodada de aplausos (interação `celebrate`, sem crise ativa, sem mudar a planta). Com movimento reduzido: crachá estático, anúncio `aria-live` e botão de continuar, sem pedir a comemoração.

### Critérios de aceite

Semente de fixture **1111** controlada no servidor; perfis fictícios `career-*`.

| Dado da ficha | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Estagiário, zero XP, conclui M01 `intern` e abre o resumo duas vezes | `test_intern_wins_desk_once_and_summary_twice_keeps_one_receipt` | 100 XP, uma promoção, um recibo | 100 XP, Técnico, 1 recibo, leituras idênticas | aprovado |
| Técnico com XP suficiente vence com 4 e depois com 5 fechamentos de primeiro contato | `test_technician_promotes_only_with_five_first_contact_closures` | promoção só no segundo | 4 → 200 XP e `condition_missing`; 5 → Analista N1, 300 XP | aprovado |
| Exemplo de borda (300 XP antes dos cinco fechamentos) | mesmo teste | continua Técnico | histórico `support_technician, support_technician, analyst_n1` | aprovado |
| Dois objetivos de coordenação, reinício entre eles | `test_two_coordination_goals_survive_a_restart_and_promote_once` (regras puras; M04/M09 ainda não existem) | dois marcos, um avanço | conforme | aprovado (fixture) |
| Mesmo slot restaurado por duas abas, finalizado em paralelo e após recarga | `test_restored_slot_and_second_tab_settle_once`, `test_parallel_settlement_of_the_same_attempt_is_unique` | uma liquidação | 1 recibo, 100 XP, 1 resultado | aprovado |
| Duas contas com o mesmo nome local | `test_two_profiles_with_the_same_company_name_are_independent`; `test_hosted.py::test_support_career_is_isolated_per_account` | perfis independentes | conforme, inclusive recibo de outro perfil → 404 | aprovado |
| Trilha completa: onze vitórias mínimas, repetir M10 | `test_complete_minimum_track_reaches_cto_at_1100_and_pays_the_final_prize_once` | CTO aos 1.100 XP, prêmio uma vez | conforme; repetição `mission_outdated`, 0 XP | aprovado (fixture) |
| Derrota repetida e abandono | `test_defeat_teaches_once_and_abandon_pays_nothing` | 20 XP uma vez por nível; abandono 0; avulsa 0 | 20, 20, 40, 40, 40 | aprovado |
| Erro de gravação | `test_write_failure_rolls_back_and_the_retry_settles_once` | sem registro parcial; nova leitura liquida uma vez | conforme | aprovado |
| Ausência de missão disponível | `test_initial_track_reaches_analyst_n3_with_the_real_games` | XP guardado, sem início | `version_limit`; início recusado `mission_mode_mismatch` | aprovado |
| Migração de perfil clássico | `test_classic_profile_opens_the_career_without_touching_classic_records` | carreira separada do salão da fama | conforme | aprovado |
| Validação do início | `test_career_start_is_validated_on_the_server` | missão, modo, semente e opções validados | 409/422 conforme; semente oculta | aprovado |
| Um cargo por resultado, excedente guardado | `test_one_rank_per_result_and_excess_xp_is_kept` | conforme | 150 → 300 XP, um cargo por vez | aprovado |
| Sequência alcançável com os modos reais | `test_initial_track_reaches_analyst_n3_with_the_real_games` | Estagiário → N3 jogando M01, M01, M03, M02 | 450 XP (N3 em `chaos`) | aprovado |
| Navegador: primeiro dia, missão real, promoção, reconexão em outro idioma com movimento reduzido | `e2e/support-career.spec.ts` | um recibo, sobreposição reaparece até confirmar, sem novo pagamento | turno vencido na interface (5×), 100 XP, PT-BR após recarga, `data-reduced`, 1 recibo | aprovado |
| Treino pelo catálogo não muda a carreira | `e2e/support-career.spec.ts` (segundo caso) | 0 XP | conforme | aprovado |
| Colegas reagem à promoção | `lifeSim.test.ts › career promotion (M11)` | interação `celebrate` ativa com aplauso, sem crise | conforme | aprovado |
| Textos dos IDs do servidor nos três idiomas | `career.test.ts` | todos presentes | conforme | aprovado |

### Balanceamento observado (semente 1111, estratégia de referência `tests/support_bot.py`)

| Jogo | `intern` | `standard` | `chaos` | Leitura |
| --- | --- | --- | --- | --- |
| Central — fechamentos de 1º contato / fechados | 10 / 10 | 14 / 14 | 18 / 18 | mínimo 5 alcançável com folga; `play_desk_limited_fcr(k)` vence com exatamente k (4 e 5 verificados) |
| Presencial — visitas de primeira / fechados | 8 / 8 | 12 / 12 | 15 / 15 | mínimo 3 alcançável com folga |
| Investigação — hipóteses de primeira / fechados | 2 / 10 | 3 / 15 | 4 / 20 | mínimo 1 exige pelo menos uma investigação sem hipótese errada |

Sequência mínima em `intern`: 100 → 200 → 300 → 400 XP (N3). A estratégia de referência é ótima; a margem para um jogador humano está nos limites de cada jogo (M01–M03), não na carreira. A tabela de XP é parâmetro inicial da ficha, sem alteração.

### Execuções

| Pasta e comando | Ambiente | Resultado | Conclusão |
| --- | --- | --- | --- |
| `backend/` · `pytest tests -p no:cacheprovider -q --cov=app --cov-fail-under=74` | local | 253 aprovados, 0 falhas, cobertura 88,46% | aprovado |
| `backend/` · `ruff check .` | local | limpo | aprovado |
| `frontend/` · `npx tsc --noEmit` · `npx eslint` (arquivos alterados) · `npm run build` | local | sem erros; build PWA gerado | aprovado |
| `frontend/` · `npx vitest run` | local | 91 arquivos, 827 testes aprovados | aprovado |
| `frontend/` · `npx playwright test e2e/support-career.spec.ts` | local, Chromium | 2 aprovados (turno real em 2,5 min) | aprovado |
| `frontend/` · `npx playwright test` (sem capturas) | local, Chromium, três lotes em primeiro plano | 40 de 40 aprovados na revisão `22f5863` (a primeira tentativa em segundo plano foi interrompida pelo sistema por falta de memória aos 25/40, sem falhas) | aprovado |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test capture-career` | local, Chromium | 3 aprovados (EN, PT-BR, inspeção ES) | capturas e vídeo gravados |

Correções durante a validação: `smoke.spec.ts` navega o menu inicial por setas e precisou de uma seta a mais (a linha Carreira entra antes do Salão da Fama); o painel ES em 390 px espremia a fala da colega — os botões agora quebram para a linha de baixo. Um clique em `result-menu` de `help-desk.spec.ts` falhou uma vez por “elemento não estável” e passou nas duas reexecuções seguintes (intermitente, sem relação com a carreira).

### Evidências visuais

| Cena (1600 × 1000) | Inglês | Português | Espanhol, teclado e movimento reduzido |
| --- | --- | --- | --- |
| `first-day` — apresentação da central a partir do menu inicial | [first-day.png](../../../../docs/screenshots/modos/career/first-day.png) | [first-day-pt.png](../../../../docs/screenshots/modos/career/first-day-pt.png) | ES conferido em 1366 × 768 e 390 × 844 sem rolagem horizontal (saída de teste) |
| `promotion` — entrega do crachá sobre o resultado do turno vencido | [promotion.png](../../../../docs/screenshots/modos/career/promotion.png) | [promotion-pt.png](../../../../docs/screenshots/modos/career/promotion-pt.png) | movimento reduzido verificado no E2E (`data-reduced`, crachá estático, anúncio) |
| `mission-progress` — Técnico com 100/200 XP, fala da colega, missão N1, linha do tempo e histórico | [mission-progress.png](../../../../docs/screenshots/modos/career/mission-progress.png) | [mission-progress-pt.png](../../../../docs/screenshots/modos/career/mission-progress-pt.png) | foco inicial no botão principal do painel |

Vídeo: [evidencias/promotion.webm](evidencias/promotion.webm) (23 s, 1280 × 800) — fim do turno na interface, entrega do crachá, retorno ao escritório e painel da carreira. O ffmpeg disponível nesta máquina não decodifica VP8, então a reação dos colegas foi comprovada pelo teste do `LifeSim` e não por quadros extraídos do vídeo.

### Parecer

Marco inicial **validado localmente**: cargos de Estagiário a Analista N3 alcançáveis com os jogos reais, XP e promoções decididos e liquidados uma única vez no servidor, recibo resistente a abas paralelas, restauração, reinício e falha de gravação, e interface com primeiro dia, missão, promoção acessível e bloqueio explicado. Pendências para a carreira completa: cargos 6–10 (aguardam M04–M10), `cto-retrospective`, aplicação visual das recompensas, Node 24, Docker e homologação hospedada real (o isolamento por conta foi verificado em TestClient).

## Carreira completa · 22/12/2026

### Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 22/12/2026 · Claude (Opus 5.5) · **Validada (local)** |
| Base e revisão avaliada | Commit `c68eac1` (trilha completa com os jogos reais), retrospectiva do CTO no commit desta seção; regras `career-1` |
| Alterações | `career.py`: requisitos dos cargos 6–10 apontam para os modos reais (`isp_support`, `night_shift`, `time_attack`, `it_management`, `managed_services`, `crisis_room`, `survival`). Os fatos medidos no servidor são `north_fiber_restored` (M06), `valid_handover` (M04), `positive_cash` (M05) e `voluntary_retreat_after_two_shifts` (M10). `career_store.view` ganhou `retrospective` quando a trilha termina. No cliente, a seção “Retrospectiva do CTO” no painel da carreira (EN/PT-BR/ES) e a captura `cto-retrospective` |
| Compatibilidade | Mesmo perfil e mesmos recibos da carreira inicial. Nenhum cargo novo paga duas vezes. A retrospectiva só lê os recibos |

### Cargos 6 a 10

| Cargo | XP mínimo | Missão | Requisito medido no servidor |
| --- | ---: | --- | --- |
| Especialista em Redes | 500 | `career_network` | vencer Provedor de Internet restabelecendo a fibra do Norte |
| Coordenador de TI | 700 | `career_coordinator` | vencer Plantão Noturno com passagem válida **e** vencer Contra o Relógio (o primeiro requisito fica guardado) |
| Gerente de TI | 800 | `career_manager` | vencer Gestão de TI com caixa positivo |
| Diretor de Tecnologia | 1.000 | `career_director` | vencer Empresa de Suporte **e** Sala de Crise |
| CTO | 1.100 | `career_cto` | Sobrevivência com encerramento voluntário após dois turnos completos |

### Critérios de aceite

| Dado | Teste (`backend/tests/test_support_career.py`) | Resultado |
| --- | --- | --- |
| Trilha mínima por regras puras | `test_complete_minimum_track_reaches_cto_at_1100_and_pays_the_final_prize_once` | CTO com 1.100 XP; prêmio final uma vez · aprovado |
| Dois objetivos de coordenação após reinício | `test_two_coordination_goals_survive_a_restart_and_promote_once` | promoção única · aprovado |
| Um cargo por resultado | `test_one_rank_per_result_and_excess_xp_is_kept` | excedente guardado · aprovado |
| Trilha completa com os jogos reais | `test_complete_track_reaches_cto_with_the_real_games` | 11 vitórias reais pela API, 9 promoções, CTO com 1.150 XP. A retrospectiva tem 11 tentativas, 11 vitórias, 9 promoções na ordem e vitórias por jogo somando 11. Uma nova tentativa de CTO é recusada · aprovado |

### Retrospectiva do CTO

Depois da última promoção, `next_mission` é nulo e a visão traz `retrospective`, calculada só a partir dos recibos:

- tentativas contadas e vitórias;
- XP total;
- data do primeiro recibo;
- cada promoção com o jogo, o nível e a data;
- vitórias por jogo.

O painel mostra isso abaixo do crachá, ao lado das recompensas “Crachá final” e “Retrospectiva”.

A captura usa a resposta real do servidor ao fim da trilha completa. Ela é gravada pelo teste acima com `CAREER_CTO_FIXTURE` em `frontend/e2e/fixtures/career-cto-view.json` e entregue ao painel pela rota interceptada do Playwright. Reproduzir as 11 partidas no navegador levaria horas sem acrescentar cobertura: a trilha é coberta pelo teste de API, e o painel pela captura.

### Evidências visuais

| Cena | EN | PT-BR | Conferência |
| --- | --- | --- | --- |
| `cto-retrospective` | [EN](../../../../docs/screenshots/modos/career/cto-retrospective.png) | [PT-BR](../../../../docs/screenshots/modos/career/cto-retrospective-pt.png) | CTO com 1.150 XP; 11 tentativas e 11 vitórias; nove promoções na ordem, com jogo, nível e data; vitórias por jogo; linha do tempo completa (`capture-career-cto.spec.ts`, 2 aprovados) |

### Parecer

Carreira completa **validada localmente**: os dez cargos são alcançáveis com os jogos reais, os requisitos são medidos no servidor e o CTO recebe uma retrospectiva lida dos próprios recibos. Seguem pendentes, como na entrega inicial, a aplicação visual das recompensas no personagem, Node 24, Docker e a homologação hospedada real.

## Revalidação da progressão · 22/12/2026

[`test_support_career.py`](../../../../backend/tests/test_support_career.py) confirma os dois percursos usados na documentação. O teste das regras puras simula onze vitórias de 100 XP e atinge o mínimo de 1.100 XP. O teste `test_complete_track_reaches_cto_with_the_real_games` joga onze partidas pela API, com dez vitórias em `intern` e uma em `chaos` na Investigação Técnica de Analista N3. O cálculo é 10 × 100 + 150 = **1.150 XP**. A retrospectiva registra nove promoções e onze vitórias. Repetir o marco de CTO não paga um segundo prêmio.

Esses testes fazem parte da [execução conjunta de B01](../B01/README.md) de 174 testes do servidor. A captura da retrospectiva usa a resposta gravada da API conforme descrito acima.
