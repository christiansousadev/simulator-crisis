# Relatório de validação · M05 · Gestão de TI (`it_management`)

[Auditorias da expansão](../README.md) · [Especificação M05](../../../../implementacoes/modos/05-gestao-de-ti.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [M01](../M01/README.md) · [M02](../M02/README.md) · [M03](../M03/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Registro inicial | 22/12/2026 · Claude (Opus 5.5) · validação local da implementação original |
| Revisão das regras | 22/12/2026 · Codex · árvore de trabalho sobre `0e98af6` · Python 3.12.5 · 15 testes do modo aprovados |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `770fdf6` (servidor), `fa8e447` (cliente) e `3caa95e` (E2E e captura); regras `it_management` versão `1.0.0`, roteiro `itm-1` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/it_management.py`, que delega visitas e estoque a `FieldSupportMode` e a falha do ERP a `TechnicalInvestigationMode`. Ganchos no núcleo: `clock_origin` (cada dia útil começa às 08h00) e `metric_tickets` (indicadores contam os chamados arquivados). Cliente: `components/support/ManagementPanels.tsx` (barra com dia, caixa e moral; aba “Gestão” com equipe, contratação, treinamento, substituto, distribuição, caixa, projeção, lançamentos e prevenção; balanço diário; demonstrativo), abas Campo e Investigação reaproveitadas, treinamento no quadro do espaço de reunião em `office/supportRoster.ts`, textos EN/PT-BR/ES em `i18n/managementStrings.ts` |
| Compatibilidade | Fila, contato e confirmações de M01, visitas e peças de M03 e ciclo de M02, sem cópia. O orçamento clássico em US$ não é tocado: aqui todo valor é BRL em centavos |
| Fora do escopo | Serviço de escala extraído para `staff.py` (as regras de equipe ficaram no modo, e a M07 as herda por subclasse) e a reunião em `BoardRoom.tsx` |

## Regras implementadas

- Mês de 20 dias úteis de 96 ticks. Cada dia começa às 08h00 com a escala registrada na abertura. A folha é debitada no fechamento, com chave estável `payroll/<dia>`. Equipe inicial: 2 N1 (R$ 90), 1 N2 (R$ 150) e 1 N3 (R$ 220), mais R$ 150 de operação, total de R$ 700 por dia. Verba de R$ 27.000, R$ 24.000 ou R$ 21.000.
- Série de base: impressão presencial P3 (M03), conta P4, ERP P3 e rede P2 (M01), nos ticks `1 + floor(72 × i / n)`, com 8, 12 ou 16 casos por dia. Estoque e reposição de M03 por dificuldade.
- Decisões: `hire_technician` (R$ 600, 900 ou 1.200; entra no dia seguinte; até 6), `train_technician` (R$ 500; 12 ticks no quadro do espaço de reunião; promove um nível; nova diária a partir do dia seguinte; uma promoção por pessoa no mês), `book_relief` (N1 R$ 180 ou N2 R$ 300; um por dia; sai no fechamento e devolve o que segura à fila), `fund_prevention` (R$ 1.000 por categoria no mês; suprime a primeira ocorrência ordinária a partir do dia seguinte) e `set_dispatch_policy` (manual, por prazo ou por gravidade). Gasto acima do saldo é recusado, e a projeção até o dia 20 aparece antes de cada gasto.
- Eventos:
  - Integração de três funcionários (P3) nos dias 1, 6, 11 e 16.
  - N2 afastado no dia 6, anunciado no balanço do dia 5.
  - Dia 12: falha P1 do ERP após atualização. É a configuração de `srv-auth` de M02, e o procedimento só começa depois de uma atualização à diretoria.
  - Dia 19: mudança de setor P2 com visita à estação.
- Fechamento: confirmações e prazos do tick 96, folha, moral (+2 equipe descansada, −4 por pessoa abaixo de 20, −3 por P1 vencido pela primeira vez, limite 0–100), saída do substituto, arquivo dos fechados e balanço que segura o relógio. `it_continue` abre o próximo dia.
- Resultado: derrota imediata com caixa negativo ou moral zero após um fechamento. No dia 20, vitória com SLA, CSAT, moral e reserva mínimos, nenhum P1/P2 aberto e ao menos 95% dos chamados gerados fechados. O demonstrativo mostra gastos por tipo, casos evitados e os três maiores motivos de atraso.

### Correções verificadas

- A folha do dia usa a escala registrada na abertura. A projeção inclui admissões e promoções em curso a partir da vigência. Um N1 treinado no primeiro dia projeta R$ 700 + 19 × R$ 760 = R$ 15.140 em folha e operação, além de R$ 500 de treinamento. A projeção continua igual ao restaurar a partida e concluir o treinamento.
- A distribuição por prazo considera o vencimento de resposta até o primeiro contato e o de resolução depois dele. Os comandos comuns de atribuição e início de trabalho verificam a disponibilidade. O modo exige nível compatível com o caso e pelo menos N2 para investigação. O jogador ainda escolhe a peça e despacha a visita.
- A saída do substituto e o afastamento de um efetivo devolvem trabalho pendente e liberam as reservas correspondentes. A prevenção de impressoras mantém a visita especial do dia 19.

## Critérios de aceite (semente 505)

| Dado | Teste (`backend/tests/test_it_management.py`) | Resultado |
| --- | --- | --- |
| `standard` sem gastos extras | `test_a_month_without_extra_spending_costs_exactly_14000` | 20 lançamentos de folha somam R$ 14.000 e restam R$ 10.000 · aprovado |
| Treinamento às 08h50, save às 09h15, avanço até 09h50 | `test_training_at_10_saved_at_15_promotes_at_22_and_costs_the_new_wage_next_shift` | uma cobrança de R$ 500, N2 promovido, folha de R$ 760 só no dia 2 · aprovado |
| Dia 6 com o N2 afastado | `test_the_absent_n2_cannot_be_assigned_and_one_relief_is_charged_once` | atribuição negada, mesmo comando repetido devolve o mesmo recibo, um substituto e R$ 300 · aprovado |
| Moral 60, uma pessoa abaixo de 20 e um P1 vencido | `test_morale_60_with_an_exhausted_person_and_a_new_p1_breach_closes_at_53_once` | 53 em duas leituras restauradas, sem novo desconto no dia seguinte · aprovado |
| Dia 20 com um P2 pendente / só P3 pendentes | `test_a_p2_left_open_on_day_20_is_a_defeat_while_only_p3_pending_still_wins` | derrota com a condição decisiva e vitória com 98,8% fechados · aprovado |
| Eventos e atualização à diretoria | `test_onboarding_waves_and_the_erp_failure_of_shift_12_need_the_directors_update` | três integrações no tick 2; `directors_update_required` antes do procedimento · aprovado |
| Contratação, prevenção e distribuição | `test_hiring_prevention_and_policy_are_validated_and_charged_once` | vaga máxima, prevenção única, um caso evitado, cobrança única · aprovado |
| Balanço segura o relógio | `test_the_summary_holds_the_clock_and_accepts_only_planning_decisions` | tick parado, ações de turno recusadas, dia 2 às 08h00 · aprovado |
| Quebra de caixa | `test_bankruptcy_after_a_closing_is_a_defeat` | derrota `bankrupt` · aprovado |
| Restauração da sessão | `test_api_start_restore_and_catalog` | balanço restaurado com o lançamento do dia · aprovado |
| Previsão inicial | `test_opening_shows_the_roster_cost_and_the_month_projection` | diária de R$ 700, folha prevista de R$ 14.000 e caixa projetado de R$ 10.000 · aprovado |
| Mudança de setor com prevenção | `test_printer_prevention_does_not_remove_the_sector_move` | P2 mantido e 18 ocorrências ordinárias evitadas até a abertura do dia 19 · aprovado |
| Substituto em visita no tick 95 | `test_departing_relief_cannot_complete_a_visit_after_leaving_the_shift` | zero peças reservadas, dois cartuchos livres e chamado triado ainda no tick 108 · aprovado |
| Distribuição por prazo | `test_dispatch_respects_required_tier_and_keeps_visits_assigned` | N1 atribuído à visita e N2 em atendimento do ERP · aprovado |
| Estratégia de referência | `test_reference_bot_respects_rules_each_tick` | 50 ticks em `intern` sem encerramento prematuro · aprovado |

### Fluxo de caixa reconciliado (padrão, semente 505, referência sem extras)

| Item | Valor |
| --- | ---: |
| Verba inicial | R$ 24.000,00 |
| Folha e operação, 20 × R$ 700 | −R$ 14.000,00 |
| Saldo final | **R$ 10.000,00** |

### Roteiro salvo com treinamento e substituto

O motor executou as 1.285 decisões de `frontend/e2e/fixtures/it-management-505-standard.json` e registrou vitória no tick 1.920. O treinamento de A-01 começa no dia 2, tick absoluto 110. O substituto N2 entra no dia 6, tick 481. O saldo confere com o valor gravado no roteiro.

| Lançamento | Valor |
| --- | ---: |
| Verba inicial | R$ 24.000 |
| Folha e operação dos dias 1 e 2 | −R$ 1.400 |
| Folha e operação dos dias 3 a 20, 18 × R$ 760 | −R$ 13.680 |
| Treinamento e substituto N2 | −R$ 800 |
| **Saldo no encerramento** | **R$ 8.120** |

Moral final 100, SLA de 99,60% e CSAT de 99,90. O teste da tabela anterior treina um N1 no primeiro dia. A diferença de um dia altera o custo da folha.

### Balanceamento observado (semente 505)

A revisão reproduziu as duas primeiras estratégias nas três dificuldades. As duas últimas linhas registram os cenários de derrota da rodada original.

| Estratégia | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| Referência (desk de M01, visitas de M03, ERP pela M02, substituto no dia 6) | vitória · R$ 12.700 | vitória · R$ 9.700 | vitória · R$ 6.700 |
| Sem substituto no dia 6 | vitória · R$ 13.000 | vitória · R$ 10.000 | vitória · R$ 7.000 |
| Ignora as visitas de campo | derrota (P2 aberto e fechados < 95%) | derrota (SLA, P2, fechados) | derrota (SLA, P2, fechados) |
| Gasta demais (2 N3 e duas prevenções) | derrota por caixa | derrota por caixa | derrota por caixa |

## Verificação das regras em 22/12/2026

Em `backend/`, a execução conjunta de `python -m pytest -q -p no:cacheprovider tests/test_it_management.py tests/test_isp_support.py tests/test_managed_services.py tests/test_support_survival.py` passou nos **66 casos**, incluindo **15 de `test_it_management.py`**. O Ruff aprovou os arquivos Python revisados. Os roteiros JSON foram reproduzidos em Python, respeitando os ticks gravados e passando cada ação por `validate_payload` e `SupportRun.command`. Esta etapa verificou os resultados do motor.

### Histórico de execuções da implementação original

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 349 aprovados com a M05 e a M07 (12 da M05); 378 ao fim da série |
| `frontend/` · `tsc`, `eslint --max-warnings 0`, `vitest run` | aprovados; 840 testes (paridade dos textos de gestão) |
| `frontend/` · `npx playwright test support-operations -g "IT management"` | aprovado: contratar no dia 1, balanço, dia 2 às 08h00 com 5 pessoas |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 CAPTURE_TICK_SECONDS=0.5 npx playwright test capture-operations -g "IT management"` | ver “Evidências visuais” |

`CAPTURE_TICK_SECONDS` encurta o tick real só no servidor de teste, porque o mês tem 1.920 ticks. A configuração é ignorada em produção, e o estado e as imagens são os mesmos.

## Evidências visuais

Em 22/12/2026 o Chromium capturou as cenas a 1600 × 1000 em EN e PT-BR com semente 505. O servidor descartável reexecuta as decisões de referência e prepara três saves reais por idioma. O navegador carrega cada save pela API pública e avança a simulação até a cena indicada. O tempo de teste usa `CAPTURE_TICK_SECONDS=0.5`. A gravação tem saltos de tempo e não serve para medir a duração natural de um turno.

| Português | English |
| --- | --- |
| [Escala e previsão da folha](../../../../docs/screenshots/modos/it_management/shift-planning-pt.png) | [Shift plan and payroll forecast](../../../../docs/screenshots/modos/it_management/shift-planning.png) |
| [Cobertura da ausência](../../../../docs/screenshots/modos/it_management/staff-shortage-pt.png) | [Covering a staff shortage](../../../../docs/screenshots/modos/it_management/staff-shortage.png) |
| [Balanço de 20 dias](../../../../docs/screenshots/modos/it_management/monthly-review-pt.png) | [20-day financial review](../../../../docs/screenshots/modos/it_management/monthly-review.png) |

[Treinamento e abertura do dia seguinte / Training and next day](evidencias/training-and-next-day.webm) · [Fluxo de captura](../../../../frontend/e2e/capture-operations.spec.ts) · [Revisão integrada](../Q01/README.md)

O roteiro fecha o dia 20 no tick 1.920 com R$ 8.120 em caixa. O vídeo mostra o deslocamento para o quadro de treinamento e o balanço diário.

## Parecer

**Validada localmente.** O mês de gestão compõe M01, M02 e M03 sem cópia de regras e acrescenta verba em centavos, folha diária, decisões de equipe, prevenção, moral, eventos do mês e demonstrativo, com o balanço segurando o relógio entre os dias.
