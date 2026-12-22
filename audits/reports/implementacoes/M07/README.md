# Relatório de validação · M07 · Empresa de Suporte (`managed_services`)

[Auditorias da expansão](../README.md) · [Especificação M07](../../../../implementacoes/modos/07-empresa-de-suporte.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [M05](../M05/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 22/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `1db88ff` (servidor), `fa8e447` (cliente) e `3caa95e` (E2E e captura); regras `managed_services` versão `1.0.0`, catálogo `ms-1` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/managed_services.py` (subclasse de `ITManagementMode`, cuja abertura e fechamento foram divididos em etapas reaproveitáveis). Cliente: o mesmo `ManagementPanels.tsx` com carteira, motivos de risco, crédito de serviço, propostas com requisitos faltantes, avaliação diária por cliente no balanço, receita e demonstrativos mensais no resultado; cliente de cada chamado no painel do chamado |
| Compatibilidade | Equipe, folha, moral, contratação, treinamento, substitutos, distribuição e balanço da M05 herdados. Os eventos e a verba da M05 ficam desligados. Todo valor é BRL em centavos inteiros; o caixa clássico em US$ continua isolado (verificado em `test_api_start_restore_and_catalog_in_brl_only`). Clientes são empresas fictícias da partida |
| Fora do escopo | Classificação entre jogadores; diagnóstico compartilhado formal (com correlação) para a falha do fornecedor de ERP: os dois P2 do dia 18 são independentes, com comunicação e trabalho separados por contrato |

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

## Critérios de aceite (semente 707)

| Dado | Teste (`backend/tests/test_managed_services.py`) | Resultado |
| --- | --- | --- |
| Só os dois contratos iniciais | `test_the_first_day_with_the_two_initial_contracts_loses_425` | receita R$ 275, folha R$ 700, −R$ 425; carteira de R$ 5.500 · aprovado |
| Clínica assinada no dia 1 | `test_the_clinic_signed_on_day_1_pays_its_fee_once_and_bills_from_day_2` | taxa única de R$ 800, nada no dia 1, R$ 400 no dia 2 · aprovado |
| Clínica ativa do dia 11 em diante | `test_a_clinic_active_from_day_11_bills_ten_days_and_nothing_extra_at_the_month` | 10 diárias = R$ 4.000, nenhum pagamento mensal extra · aprovado |
| Supermercado com dias ruins 4 e 5 | `test_two_bad_days_in_a_row_cancel_the_market_after_its_last_revenue` | cancelado no fim do dia 5 após a receita de R$ 200; nada no dia 6 · aprovado |
| Mesmo cenário com crédito | `test_a_service_credit_on_day_5_keeps_the_market_with_one_bad_day_counted` | débito único de R$ 200, alerta mantido, sequência 1 · aprovado |
| ERP compartilhado | `test_the_shared_erp_failure_keeps_communications_and_work_per_contract` | só a faculdade registra resposta; o segundo trabalho simultâneo do mesmo técnico é recusado · aprovado |
| Lucro zero contra um centavo no dia 40 | `test_profit_of_zero_loses_and_one_cent_wins_on_day_40` | derrota com zero (condição `profit`) e vitória com um centavo · aprovado |
| Propostas | `test_offers_show_what_is_missing_and_one_signature_per_day` | requisitos faltantes e uma assinatura por dia · aprovado |
| Linhas por dificuldade | `test_each_difficulty_has_a_winning_and_a_losing_line` | crescer vence; não crescer quebra o caixa · aprovado |

### Balanceamento observado (semente 707, estratégia de referência que cresce quando a proposta é elegível)

| Estratégia | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| Referência | vitória · 6 clientes · lucro R$ 260.450 | vitória · 6 clientes · R$ 220.700 | vitória · 6 clientes · R$ 175.950 |
| Não cresce | — | derrota por caixa no dia 33 | derrota por caixa no dia 26 |
| Ignora o supermercado | — | derrota (cancelamento, reputação e clientes) | derrota por caixa no dia 28 |

A partida das capturas cresce pelo catálogo e deixa o supermercado sem atendimento nos dias 4 e 5. Resultado: alerta no dia 4, cancelamento no dia 5 e vitória no dia 40 com os demais clientes.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 349 aprovados com M05 e M07 (12 da M07); 378 ao fim da série |
| `frontend/` · `npx playwright test support-operations -g "Support company"` | aprovado: assinar a clínica pelo painel, receita de R$ 275 no balanço, clínica ativa no dia 2 |
| `frontend/` · capturas com `CAPTURE_TICK_SECONDS=0.5` | ver “Evidências visuais” |

## Evidências visuais

Ver a tabela de cenas abaixo, preenchida após a conferência das capturas.

## Parecer

**Validada localmente.** A prestadora herda a gestão da M05 e acrescenta carteira, propostas, receita diária por contrato, avaliação diária por cliente, risco e cancelamento, crédito de serviço, reputação e dois demonstrativos mensais, tudo em BRL e isolado do caixa clássico.
