# Relatório de validação · B02 · Chamados, SLA e indicadores

[Auditorias da expansão](../README.md) · [Especificação B02](../../../../implementacoes/base/02-chamados-e-indicadores.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [M01](../M01/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | `b9edb66` + alterações desta entrega |
| Ambiente | Windows 11, Python 3.12.5, SQLite temporário, Node 22.15.0, Chromium do Playwright |
| Alterações | `backend/app/engine/support/cases.py` (8 casos de M01, 13 soluções, perguntas, solicitantes fictícios), `metrics.py` (fórmulas), `run.py` (8 estados, comandos comuns, agendamento de respostas e confirmações, violações), `commands.py` (cargas fechadas) |
| Compatibilidade | Independente do índice de disponibilidade e do SLA clássicos (que continuam em `formulas.py`) |
| Fora do escopo | `link_incident` (B04/M02), espera externa (`waiting_external`, M04/M06), `handoff_shift` (M04) — o estado já existe no modelo e entra com as respectivas entregas |

## Regras implementadas

- **Estados:** `new`, `triaged`, `waiting_user`, `assigned`, `in_progress`, `waiting_external`, `resolved`, `closed`. Transições recusadas devolvem um código localizável e não consomem revisão, tempo, energia nem gerador.
- **Prazos a partir da abertura:** P1 1/6, P2 2/12, P3 4/24, P4 8/48 ticks. Calculados pela prioridade **efetiva** na criação; reclassificar (inclusive rebaixar) não reinicia o prazo. O tick limite cumpre (inclusivo); a violação é registrada uma única vez por tipo (`response_breached`, `resolution_breached`).
- **Primeira resposta:** primeiro `publish_update` ou `ask_user` válido. Triagem e atribuição não contam.
- **Pergunta:** resposta no tick seguinte; uma pergunta pendente por chamado; a pergunta útil revela a pista e, no caos, o alcance.
- **Solução:** reserva o técnico pela duração (com +1 tick se energia < 20 na partida da tarefa); ao terminar, `resolved` e confirmação interna no tick seguinte. Solução plausível errada consome o esforço e é recusada (volta a `triaged`, `refusals` +1). Solução fora da categoria escolhida ou nível insuficiente → erro sem custo.
- **Escalonamento:** volta a `triaged` com nível mínimo seguinte, libera o técnico, preserva prazos e pistas; escalonamento acima do necessário quando o responsável já era habilitado conta como inadequado (−5 de CSAT).

### Fórmulas (exatamente como no código)

- SLA = 100 × fechados que cumpriram resposta **e** confirmação ÷ (fechados + abertos com ao menos uma violação). Denominador 0 → `null` (“Sem amostra”), que nunca cumpre mínimo.
- CSAT = média das notas das confirmações positivas; nota = 100 − 15 (resposta tardia ou ausente) − 25 (confirmação tardia) − 10 × recusas − 5 × escalonamentos inadequados, limitada a 0–100.
- TME = 5 × média(`first_response_tick − created_tick`) dos respondidos; TMA = 5 × soma dos ticks de trabalho efetivo dos fechados ÷ fechados; tempo médio até a confirmação também exposto.
- FCR = 100 × fechados sem escalonamento, transferência, segunda tentativa ou recusa ÷ fechados. Reabertura = 100 × chamados com recusa ÷ chamados com ao menos uma confirmação processada.
- Backlog = fora de `closed` (inclui `resolved`), com vencidos, mais antigo e distribuição P1–P4. Fila ordenada por prazo pendente mais próximo, prioridade declarada, chegada e ID.

### Exemplo calculado (teste `test_b02_reference_example_and_denominator`)

Quatro casos abertos no tick 0, avaliados no tick 14: A P1 respondido em 1 e fechado em 6 (nota 100); B P2 respondido em 3 (prazo 2, −15) e fechado em 11 (nota 85); C P2 respondido em 2 e aberto (prazo de confirmação 12 vencido); D P4 respondido em 4 aguardando fornecedor. SLA = 1 ÷ (2 + 1) = 33,3%; CSAT = (100 + 85) ÷ 2 = 92,5; TME = 5 × (1 + 3 + 2 + 4) ÷ 4 = 12,5 min; backlog 2, um vencido. Fechar C no tick 15 mantém o denominador 3.

## Critérios de aceite

| Critério | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Exemplo da ficha | `test_support_core.py::test_b02_reference_example_and_denominator` | 1/3, 92,5, 12,5, backlog 2/1 | idêntico | aprovado |
| Prazo no limite e no tick seguinte | `test_deadline_is_inclusive_and_violation_counts_once` | limite cumpre, +1 viola | conforme | aprovado |
| Rebaixar P1 não reinicia prazo, violação conta uma vez | `test_help_desk.py::test_downgrading_the_p1_keeps_the_original_deadline_and_counts_the_delay_once` | prazo 42, fechado 43, 1 violação, CSAT 75 | conforme | aprovado |
| Atribuições concorrentes | `test_busy_agent_and_repeated_command`, `test_two_tabs_same_agent_only_one_decision` | uma aceita, outra recusada | conforme | aprovado |
| Caso reaberto | `test_refusal_reopens_once_and_a_restored_line_does_not_duplicate` | uma recusa, prazo original | conforme | aprovado |
| Amostra vazia | `test_b02_reference_example_and_denominator`, `test_equality_counts_as_success` | `null` não cumpre | conforme | aprovado |
| Mesmo ID não aparece em duas filas e a tela mostra os totais do servidor | E2E `help-desk.spec.ts`; captura `shift-result` | numerador e amostra visíveis | “71,4% · 10/14”, “n=14” | aprovado |

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `python -m pytest tests -p no:cacheprovider -q --cov=app --cov-fail-under=74` | 201 aprovados, 86,51% total; `metrics.py` 100%, `run.py` 88%, núcleo de suporte 91% |
| `frontend/` · `npx vitest run src/components/support` | 12 aprovados (formatação de prazos, amostras e textos de todos os IDs do servidor nos três idiomas) |

## Evidências visuais

| Cena | Inglês | Português |
| --- | --- | --- |
| Fila com dois impactos e prazos | [queue.png](../../../../docs/screenshots/modos/help_desk/queue.png) | [queue-pt.png](../../../../docs/screenshots/modos/help_desk/queue-pt.png) |
| Recusa e prazo original | [reopened.png](../../../../docs/screenshots/modos/help_desk/reopened.png) | [reopened-pt.png](../../../../docs/screenshots/modos/help_desk/reopened-pt.png) |
| Indicadores com numerador e amostra | [shift-result.png](../../../../docs/screenshots/modos/help_desk/shift-result.png) | [shift-result-pt.png](../../../../docs/screenshots/modos/help_desk/shift-result-pt.png) |

## Parecer

**Validada.** Estados, prazos e indicadores são calculados no servidor e exibidos com o mesmo numerador e amostra. Estados de espera externa, vínculo a investigação e passagem de turno entram com B04, M02, M04 e M06, que reutilizam este modelo.
