# Relatório de validação · M07 · Empresa de Suporte (`managed_services`)

[Auditorias da expansão](../README.md) · [Especificação M07](../../../../implementacoes/modos/07-empresa-de-suporte.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [M05](../M05/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Registro inicial | 22/12/2026 · Claude (Opus 5.5) · validação local da implementação original |
| Revisão das regras | 22/12/2026 · Codex · árvore de trabalho sobre `0e98af6` · Python 3.12.5 · 15 testes do modo aprovados |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `1db88ff` (servidor), `fa8e447` (cliente) e `3caa95e` (E2E e captura); regras `managed_services` versão `1.0.0`, catálogo `ms-1` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/managed_services.py` (subclasse de `ITManagementMode`, cuja abertura e fechamento foram divididos em etapas reaproveitáveis). Cliente: o mesmo `ManagementPanels.tsx` com carteira, motivos de risco, crédito de serviço, propostas com requisitos faltantes, avaliação diária por cliente no balanço, receita e demonstrativos mensais no resultado; cliente de cada chamado no painel do chamado |
| Compatibilidade | Equipe, folha, moral, contratação, treinamento, substitutos, distribuição e balanço da M05 herdados. Os eventos e a verba da M05 ficam desligados. Todo valor é BRL em centavos inteiros; o caixa clássico em US$ continua isolado (verificado em `test_api_start_restore_and_catalog_in_brl_only`). Clientes são empresas fictícias da partida |
| Limites e histórico | A primeira implementação tratava os dois P2 do dia 18 como casos independentes. A revisão integrou a investigação compartilhada de M02. A classificação entre jogadores e a encenação da assinatura na sala de reunião ficam fora desta verificação. |

## Regras implementadas

- Catálogo `ms-1` com seis clientes. Começam ativos o escritório contábil e o supermercado (R$ 5.500 por mês).

  | Cliente | Usuários | Mensalidade | Chamados por dia | SLA | Reputação mínima | Equipe mínima |
  | --- | ---: | ---: | ---: | ---: | ---: | ---: |
  | Escritório contábil | 15 | R$ 1.500 | 1 | 75% | — | 2 |
  | Supermercado | 40 | R$ 4.000 | 2 | 80% | — | 3 |
  | Clínica | 80 | R$ 8.000 | 3 | 85% | 65 | 4 |
  | Faculdade | 250 | R$ 20.000 | 4 | 85% | 72 | 4 |
  | Indústria | 500 | R$ 45.000 | 5 | 90% | 78 | 5 |
  | Rede de hospitais | 1.500 | R$ 120.000 | 7 | 95% | 85 | 6 |
- `sign_contract {client_id, offer_id}`:
  - exige reputação, equipe efetiva, caixa e um dia futuro;
  - cobra 10% da mensalidade;
  - uma assinatura por dia;
  - ativação no dia seguinte e primeira receita no fechamento desse dia.
- Abertura: os volumes entram em rodízio pela ordem do catálogo, mais os extras da dificuldade (nenhum, 1 P3, ou 1 P2 e 1 P3) em rodízio contínuo entre os dias. Os chamados chegam em `floor(72 × i / n)`. Cada chamado leva o contrato do cliente.
- Fechamento:
  - **Receita:** `mensalidade / 20` por contrato ativo ou em risco na abertura, uma vez por dia atendido, com chave estável `revenue/<contrato>/<dia>`.
  - **Avaliação diária por cliente:** é dia ruim com SLA do dia abaixo do contrato, CSAT abaixo de 70 ou P1 vencido aberto. É dia bom com amostra de SLA e CSAT nos limites. Nos demais casos o dia é neutro.
  - **Situação do contrato:** um dia ruim deixa o contrato em risco, e o segundo seguido o cancela depois da última receita. Dia bom volta a ativo. Dia neutro interrompe a sequência.
  - **Reputação:** +1 se todos tiveram dia bom, −2 por dia ruim, −5 por cancelamento.
  - **Demonstrativo mensal** nos dias 20 e 40.
- `offer_service_credit {contract_id}`: uma vez por contrato em risco na campanha. Custa 5% da mensalidade e zera a sequência, mantendo o alerta.
- Eventos:
  - Dia 5: parada de vendas P1 no supermercado e P2 da recepção da clínica no tick 0.
  - Dia 18: falha do fornecedor de ERP com um P2 para a faculdade e outro para a indústria.
  - Dia 35: P1 de enlace entre unidades da rede de hospitais.
- Resultado:
  - Derrota com caixa negativo, moral ou reputação zero, ou sem clientes.
  - No dia 40, vitória com os mínimos de clientes ativos, receita contratada e CSAT, lucro positivo, nenhum contrato em risco, nenhum P1 aberto e SLA acumulado de cada cliente dentro da meta.

### Correções verificadas

- A abertura do dia 5 emite os chamados urgentes no mesmo tick. O roteiro de teste passou a ignorar o supermercado somente durante o atendimento, preservando todas as chegadas ao executar `it_continue`.
- No tick local 36 do dia 18, faculdade e indústria ativas compartilham uma investigação `database_dependency`. Um único procedimento técnico recupera os dois P2 vinculados. O contato e a confirmação permanecem individuais. O cliente oferece a aba de investigação e filtros por empresa na fila e nos últimos 30 lançamentos.
- A projeção soma futuras receitas a partir da ativação de cada contrato e usa a folha de M05 com admissões e treinamentos. O balanço leva em conta a receita do dia e os cancelamentos. O campo `shift` diferencia lançamentos de dias que compartilham o tick de fechamento e abertura.
- O limite de promoções reinicia no dia 21. O segundo treinamento da mesma pessoa usa uma chave de despesa específica do mês. A avaliação final também exige que o motivo do encerramento seja `campaign_closed`.

## Critérios de aceite (semente 707)

| Dado | Teste (`backend/tests/test_managed_services.py`) | Resultado |
| --- | --- | --- |
| Só os dois contratos iniciais | `test_the_first_day_with_the_two_initial_contracts_loses_425` | receita R$ 275, folha R$ 700, −R$ 425; carteira de R$ 5.500 · aprovado |
| Clínica assinada no dia 1 | `test_the_clinic_signed_on_day_1_pays_its_fee_once_and_bills_from_day_2` | taxa única de R$ 800, nada no dia 1, R$ 400 no dia 2 · aprovado |
| Clínica ativa do dia 11 em diante | `test_a_clinic_active_from_day_11_bills_ten_days_and_nothing_extra_at_the_month` | 10 diárias = R$ 4.000, nenhum pagamento mensal extra · aprovado |
| Supermercado com dias ruins 4 e 5 | `test_two_bad_days_in_a_row_cancel_the_market_after_its_last_revenue` | cancelado no fim do dia 5 após a receita de R$ 200; nada no dia 6 · aprovado |
| Mesmo cenário com crédito | `test_a_service_credit_on_day_5_keeps_the_market_with_one_bad_day_counted` | débito único de R$ 200, alerta mantido, sequência 1 · aprovado |
| ERP compartilhado | `test_the_shared_erp_failure_keeps_communications_and_work_per_contract` | só a faculdade registra resposta; o segundo trabalho simultâneo do mesmo técnico é recusado · aprovado |
| Um procedimento para dois clientes | `test_one_shared_erp_investigation_recovers_both_clients_with_separate_confirmations` | dois vínculos, uma intervenção, dois fechamentos com confirmação individual no tick posterior à recuperação · aprovado |
| Dia 5 com supermercado e clínica | `test_shift_five_opens_with_both_urgent_requests_even_when_the_bot_neglects_market` | P1 e P2 presentes no tick 384 · aprovado |
| Assinatura da clínica e contratação de N2 no primeiro dia | `test_ending_and_opening_share_a_tick_but_do_not_repeat_expenses_or_anticipate_revenue` | 39 diárias novas na projeção. Gastos de R$ 2.400 no dia 1 e R$ 850 no dia 2, com saldo conciliado · aprovado |
| Lucro zero contra um centavo no dia 40 | `test_profit_of_zero_loses_and_one_cent_wins_on_day_40` | derrota com zero (condição `profit`) e vitória com um centavo · aprovado |
| Propostas | `test_offers_show_what_is_missing_and_one_signature_per_day` | requisitos faltantes e uma assinatura por dia · aprovado |
| Linhas por dificuldade | `test_each_difficulty_has_a_winning_and_a_losing_line` | crescer vence nas três dificuldades. Manter só a carteira inicial gera prejuízo e derrota nas três · aprovado |

### Balanceamento observado (semente 707, estratégia de referência que cresce quando a proposta é elegível)

| Estratégia | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| Referência | vitória · 6 clientes · lucro R$ 260.450 | vitória · 6 clientes · R$ 220.700 | vitória · 6 clientes · R$ 175.950 |
| Não cresce | derrota por metas no dia 40 · prejuízo de R$ 17.000 | derrota por caixa no dia 33 | derrota por caixa no dia 26 |
| Ignora o supermercado em todos os turnos | vitória · 5 clientes · lucro R$ 132.550 | vitória · 5 clientes · lucro R$ 87.800 | derrota por caixa no dia 19 |

A tabela usa `tests/management_bot.py` com `company_strategy()`, `grow=False` e `skip_clients=("market",)`, respectivamente. A rodada antiga registrava derrota no padrão e quebra no dia 28 no caos na última linha. A revisão preserva as chegadas do tick zero e mede novamente os três cenários.

### Livro-caixa do roteiro salvo

O roteiro `frontend/e2e/fixtures/managed-services-707-standard.json` usa uma quarta estratégia. Deixa o supermercado sem atendimento nos dias 4 e 5 e não concede crédito. A revisão substituiu o roteiro anterior, cujo lucro gravado era R$ 118.300. As 2.800 decisões atuais foram reproduzidas com a fila completa até o tick 3.840. A prestadora faturou a última diária do supermercado antes do cancelamento no dia 5. Terminou com cinco clientes ativos, reputação 99, SLA global de 99,27% e CSAT de 99,71.

| Item | Valor no dia 40 |
| --- | ---: |
| Receita realizada | R$ 180.600 |
| Folha e operação | −R$ 33.250 |
| Aquisição de contratos | −R$ 19.300 |
| Contratação de pessoal | −R$ 1.800 |
| **Lucro acumulado** | **R$ 126.250** |
| Caixa inicial | R$ 14.000 |
| **Caixa final** | **R$ 140.250** |
| Mensalidade da carteira ativa, apenas para projeção | R$ 194.500 |

No dia 20, a receita acumulada era R$ 28.100, o lucro R$ 10.250 e o caixa R$ 24.250. A indústria ainda não estava ativa no dia 18 desse roteiro. O teste de investigação compartilhada usa a estratégia de referência com crescimento antecipado.

## Verificação das regras em 22/12/2026

Em `backend/`, a execução conjunta de `python -m pytest -q -p no:cacheprovider tests/test_it_management.py tests/test_isp_support.py tests/test_managed_services.py tests/test_support_survival.py` passou nos **66 casos**, incluindo **15 de `test_managed_services.py`**. O Ruff aprovou os arquivos Python revisados. Os roteiros JSON foram reproduzidos em Python, respeitando os ticks gravados e passando cada ação por `validate_payload` e `SupportRun.command`. Esta etapa verificou os resultados do motor.

### Histórico de execuções da implementação original

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 349 aprovados com M05 e M07 (12 da M07); 378 ao fim da série |
| `frontend/` · `npx playwright test support-operations -g "Support company"` | aprovado: assinar a clínica pelo painel, receita de R$ 275 no balanço, clínica ativa no dia 2 |
| `frontend/` · capturas com `CAPTURE_TICK_SECONDS=0.5` | ver “Evidências visuais” |

## Contato com cliente em risco · B04

O treino avulso pode abrir a carta `client_threatens_cancel` no fechamento diário. Se houver mais de um novo risco, a carta destaca o contrato com maior mensalidade. O jogador escolhe entre o crédito elegível de 5% e a primeira resposta ao próximo chamado daquele cliente. A priorização mantém a gravidade e os prazos originais e bloqueia o crédito no mesmo balanço. Avançar o dia sem decidir prioriza o contato sem débito. Na semente 707, a oferta do supermercado vale R$ 200 no quarto dia.

## Evidências visuais

O [roteiro de operações](../../../../frontend/e2e/capture-operations.spec.ts) usa a semente 707 na dificuldade padrão. O servidor descartável reproduz os comandos e salva nos ticks 383, 479 e 3.839. O navegador restaura o slot e avança até cada fechamento. As capturas de 22/12/2026 foram conferidas em inglês e português a 1600 × 1000, com Node 24.24.0 e Chromium. A aceleração e os saltos entre saves impedem medir a duração natural da campanha pelo vídeo.

| Momento observado | Português | English |
| --- | --- | --- |
| Dia 1 às 08h, dois ativos e R$ 5.500 por mês | [Carteira](../../../../docs/screenshots/modos/managed_services/client-portfolio-pt.png) | [Portfolio](../../../../docs/screenshots/modos/managed_services/client-portfolio.png) |
| Clínica com 80 usuários, três chamados diários, SLA 85%, taxa de R$ 800 e início no dia 2 | [Proposta](../../../../docs/screenshots/modos/managed_services/clinic-proposal-pt.png) | [Clinic proposal](../../../../docs/screenshots/modos/managed_services/clinic-proposal.png) |
| Dia 4, supermercado com SLA 0% e crédito disponível de R$ 200 | [Contrato em risco](../../../../docs/screenshots/modos/managed_services/contract-at-risk-pt.png) | [Contract at risk](../../../../docs/screenshots/modos/managed_services/contract-at-risk.png) |
| Dia 5 sem crédito, perda de R$ 4.000 por mês | [Cancelamento](../../../../docs/screenshots/modos/managed_services/cancellation-pt.png) | [Cancellation](../../../../docs/screenshots/modos/managed_services/cancellation.png) |
| Dia 40, cinco clientes ativos e 547 de 551 chamados no SLA | [Resultado dos dois meses](../../../../docs/screenshots/modos/managed_services/business-result-pt.png) | [Two-month statement](../../../../docs/screenshots/modos/managed_services/business-result.png) |

**Conciliação do resultado.** A folha de R$ 33.250, as taxas de R$ 19.300 e as contratações de R$ 1.800 totalizam R$ 54.350. Dos R$ 180.600 recebidos, restam R$ 126.250 de lucro. Com o caixa inicial de R$ 14.000, o saldo final confere em R$ 140.250. O painel inicial rola para mostrar as demais propostas.

O vídeo contém dois percursos. No primeiro, a clínica é assinada pelo painel e o atendimento de T-002 começa dez ticks depois da referência. O SLA de 50% deixa o supermercado em risco. A oferta de R$ 200 zera a sequência de dias ruins e preserva o alerta. A clínica entra em atividade no dia 2 e o supermercado volta a ativo no fechamento com SLA de 100%. Em seguida, o roteiro restaura o save da campanha original para mostrar os dias 4 e 5 sem crédito e o cancelamento. A concessão de crédito, sozinha, não comprova recuperação.

[Assinatura, recuperação e cancelamento / Signing, recovery and cancellation](evidencias/portfolio-signing-risk.webm) · [Revisão integrada](../Q01/README.md)

## Parecer

**Validada localmente.** A prestadora herda a gestão da M05 e acrescenta carteira, propostas, receita diária por contrato, avaliação diária por cliente, risco e cancelamento, crédito de serviço, reputação e dois demonstrativos mensais, tudo em BRL e isolado do caixa clássico.

## Cenas adicionais da revisão integrada · 22/12/2026

| Português | English |
| --- | --- |
| [Assinatura na recepção](../../../../docs/screenshots/modos/managed_services/clinic-signing-pt.png) | [Signing at reception](../../../../docs/screenshots/modos/managed_services/clinic-signing.png) |
| [Crédito ou prioridade no novo dia](../../../../docs/screenshots/modos/managed_services/client-threatens-cancel-pt.png) | [Credit or priority next day](../../../../docs/screenshots/modos/managed_services/client-threatens-cancel.png) |
