# Relatório de validação · M06 · Provedor de Internet (`isp_support`)

[Auditorias da expansão](../README.md) · [Especificação M06](../../../../implementacoes/modos/06-provedor-de-internet.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [M01](../M01/README.md) · [M02](../M02/README.md) · [M03](../M03/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 22/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `1e8ed15` (servidor), `fa8e447` (cliente) e `3caa95e` (E2E e captura); regras `isp_support` versão `1.0.0`, roteiro `isp-1` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/isp_support.py`, cinco casos e cinco soluções fictícias do provedor em `cases.py`. A missão de carreira “Especialista em Redes” passou a apontar para `isp_support`. Cliente: `components/support/IspPanels.tsx` (aba “Rede”: segmentos com a última leitura, ler e declarar, quedas com informar, equipe, contingência ou fornecedor, medidor de assinante-minutos, equipe de campo; seção do assinante no chamado; balanço da rede), leitura e contingência como trabalho de tela no escritório, textos EN/PT-BR/ES |
| Compatibilidade | Fila, contato e soluções individuais de M01. A rede é fictícia e não toca equipamentos reais nem o estado clássico dos serviços |
| Fora do escopo | Mapa de topologia gráfico em `ServiceMapView.tsx`: a topologia aparece como lista acessível na aba Rede, com áreas e assinantes afetados por área |

## Regras implementadas

- Rede de 600 assinantes fictícios: Centro com 300 (`C001`–`C300`), Norte com 200 e Sul com 100. Cada área tem ponto de distribuição e enlace local, e um trânsito compartilhado alimenta as três. Verba de R$ 1.500 por turno.
- Relatos individuais: Wi-Fi instável (P3, N1, 2 ticks), cadastro pendente (P3, N2, 3 ticks) e fatura (P4, N1, 2 ticks), nos ticks `floor(72 × i / (n − 1))`, com assinantes sorteados fora dos reservados aos eventos.
- Eventos privados:

  | Evento | Momento | Falha | Assinantes |
  | --- | --- | --- | --- |
  | A | 12 | Fibra no Norte | 200 |
  | B | 13 | Equipamento desligado de `N005` | 1 |
  | C | 42 | Trânsito | 600 |
  | D | 43 | Energia no Sul | 100 |
- `inspect_segment`: N2/N3 livre, 1 tick, leitura datada.
- `declare_outage`: exige a leitura mais recente, anormal e feita depois da última mudança do segmento, além de não haver queda aberta no mesmo segmento.
- `link_incident`: vincula só a área compatível.
- `publish_update` com `incident_id`: conta como primeira resposta só para os relatos alcançados.
- `dispatch_repair`: uma missão por vez. A leva 2 + 3 + 2 ticks e custa R$ 300; D leva 2 + 1 + 2 ticks e custa R$ 400.
- `request_recovery` para o trânsito: contingência pelo N3 (2 ticks, R$ 600) ou espera do fornecedor (8 ticks, sem custo, N3 liberado na hora).
- Restauração: cada relato vinculado é retestado. O assinante ainda sem sinal por outra falha espera; o de defeito local recusa e volta à triagem com o prazo original.
- Impacto: `5 ×` assinantes distintos sem acesso por intervalo `[t, t+1)`, contando cada assinante uma vez. Disponibilidade = `100 × (1 − impacto / 288.000)`, e a meta compara o inteiro bruto.

## Critérios de aceite (semente 606)

| Dado | Teste (`backend/tests/test_isp_support.py`) | Resultado |
| --- | --- | --- |
| A restaurada em 18 e B ativa até 20 | `test_north_restored_at_18_and_the_device_back_at_20_cost_6010_subscriber_minutes` | `200 × 6 × 5 + 1 × 2 × 5 = 6.010`, sem duplicar `N005` · aprovado |
| C e D simultâneas no caos | `test_transit_and_south_together_add_3000_for_600_distinct_subscribers` | +3.000 no intervalo 43–44 · aprovado |
| Sul restabelecido em 47 | `test_south_restored_at_47_lets_the_south_p1_confirm_at_48_and_the_crew_back_at_49` | `S011` e `S012` confirmam em 48 (limite do P1), equipe de volta em 49 · aprovado |
| Quatro relatos de A | `test_four_linked_reports_get_one_update_one_visit_and_1200_left` | quatro respostas, nenhum fechamento imediato, uma visita, R$ 1.200 · aprovado |
| `N005` vinculado a A | `test_a_device_fault_linked_to_the_north_returns_to_triage_with_its_deadline` | os quatro de A fecham; `N005` volta à triagem com o prazo · aprovado |
| Save na ida | `test_a_restore_on_the_way_out_keeps_one_charge_and_the_same_impact_series` | uma cobrança e a mesma série de impacto · aprovado |
| Impacto 30.000 e 30.005 | `test_the_impact_limit_is_compared_on_the_raw_integer` | vitória no limite, derrota com 30.005 · aprovado |
| Leitura atual | `test_declaring_needs_a_current_abnormal_reading` | normal recusada; N1 não lê · aprovado |
| Fornecedor no padrão | `test_waiting_for_the_provider_costs_the_standard_goals` | derrota por impacto com o motivo `provider_wait` · aprovado |

### Balanceamento observado (semente 606)

| Estratégia | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| Referência (lê a área, declara, informa, envia a equipe, contingência no trânsito) | vitória · 6.020 | vitória · 18.020 · R$ 900 | vitória · 20.020 · R$ 1.300 |
| Espera o fornecedor | vitória | derrota · 36.020 · SLA 70% | derrota · 38.020 · SLA 65% |
| Não repara | derrota · 84.000 | derrota · 90.000 | derrota · 115.500 |

Na validação apareceu uma regra a corrigir: uma leitura antiga, de antes do reparo, permitia declarar de novo a queda do Norte. Agora a declaração exige leitura posterior à última mudança do segmento (`reading_outdated`).

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 364 aprovados com a M06 (15 da M06); 378 ao fim da série |
| `frontend/` · `npx playwright test support-operations -g "Internet provider"` | aprovado: ler, declarar e reparar o Norte pelo painel; turno inteiro com vitória |
| `frontend/` · capturas | ver “Evidências visuais” |

## Evidências visuais

Ver a tabela de cenas abaixo, preenchida após a conferência das capturas.

## Parecer

**Validada localmente.** O centro de operações distingue queixa individual de falha coletiva, mede o impacto por assinante sem duplicar sobreposições, e recupera áreas por equipe, contingência ou fornecedor com reteste individual, nas três línguas.
