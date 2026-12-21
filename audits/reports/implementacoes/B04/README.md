# Relatório de validação · B04 · Correlação de chamados e eventos de operação

[Auditorias da expansão](../README.md) · [Especificação B04](../../../../implementacoes/base/04-correlacao-e-eventos.md) · [M02](../M02/README.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada com pendências registradas** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, após `95a62f0` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright 1.63, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/correlation.py` (investigações, vínculos, sugestões, qualidade do agrupamento, linha do tempo), `backend/app/engine/support/events.py` (baralho de imprevistos), efeitos das cartas e `respond_event` em `modes/help_desk.py`, opção `options.events` em `POST /api/modes/start`, recoloração de exibição do rack em `simulator.py` (`_displayed_services`). Cliente: `components/support/EventBanner.tsx`, opção “Imprevistos” no catálogo, tipos e textos EN/PT-BR/ES |
| Compatibilidade | Sem migração: baralho e investigações vivem no bloco `support` (versão 1) do `runtime_json`. Partidas sem a opção não ganham `deck`. O estado clássico dos serviços nunca é alterado pelo suporte; só a exibição do rack diagnosticado muda |

## Regras implementadas

### Correlação (usada por M02)

- Causa privada por onda (`cause_id`, serviço, sinais, procedimento) nunca publicada; a investigação pública tem `incident_id` próprio (`INV-NN`) e só revela o serviço depois da recuperação. Cada relato mantém o seu `ticket_id`, responsáveis, respostas e prazos.
- Vínculo uma vez por relato (`already_linked`), desvínculo antes da intervenção (`intervention_in_progress`) e nunca depois da recuperação. Agrupamento plausível errado é aceito sem dar a resposta: o caso local recusa a correção na confirmação e perde o vínculo (`unlink` com motivo `refused`).
- Relato associado depois da recuperação: reteste de um tick, sem reaplicar o procedimento.
- Sugestão “Investigar em conjunto” quando há pelo menos três relatos abertos com o mesmo sintoma em seis ticks, com o motivo exposto.
- Resumo: precisão = acertos ÷ vinculados e cobertura = acertos ÷ relacionados reais (`null` com amostra vazia), linha do tempo por onda e ações perdidas. SLA e CSAT de B02 preservados.

### Baralho de imprevistos

- Carta com `event_id`, código, aviso (2 ticks antes), início, prazo de decisão (3 ticks), opções, opção automática, efeito único e estado (`warned` → `open` → `resolved`). O servidor sorteia pela semente e persiste baralho e cursor em `mode_state["deck"]`; cartas ainda não avisadas ficam ocultas.
- 1/2/3 cartas em `intern`/`standard`/`chaos`, horários candidatos 0, 24 e 48 (+6 para que a primeira decisão nunca coincida com a abertura). Lista fixa disponível para M12. Cartas que exigem sistemas ausentes (visitas, estoque, contratos, provedor) são descartadas antes do sorteio.
- `respond_event {event_id, option_id}`; sem resposta até o prazo, aplica a opção automática e registra `auto: true`.
- **Contagens fechadas preservadas:** as cartas convertem ou antecipam casos já previstos (não P1, mais próximos primeiro) em vez de somar chamados; sem casos previstos, a fila fica como estava.

| Carta | Opções | Efeito verificado |
| --- | --- | --- |
| Segunda-feira de alta demanda | manter fila · adiantar triagem | dois casos previstos chegam agora; a preparação já responde aos dois |
| Volta das férias | um a um · aviso coletivo | dois casos previstos viram recuperação de conta; o aviso conta como primeira resposta dos dois |
| Atestado médico | redistribuir | um técnico sai por 12 ticks, pendências voltam à fila sem reiniciar prazos; nunca remove o único de um nível |
| Queda de energia | aguardar · reserva | correções bloqueadas por 6 ticks (`power_outage`) ou N2 ocupado 2 ticks na reserva |
| Entrada de funcionários | um a um · integração | dois casos previstos viram acesso; a integração ocupa o N1 por 3 ticks e resolve os dois, que confirmam individualmente |
| Atualização do ERP | adiar · agora | dois casos previstos viram perfil de ERP agora ou daqui a 12 ticks |
| Diretor com urgência | explicar prazo · desviar alguém | um caso previsto vira pedido da diretoria com resposta de prazo ou atribuído na hora |
| Fechamento do mês | vigiar lote · investigar agora | N2 vigia 2 ticks e evita a reclamação; sem vigiar, um caso previsto vira reclamação de ERP |

## Critérios de aceite

| Dado | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Cartas por nível e elegibilidade (30 sementes) | `test_cards_per_level_and_eligibility` | 1/2/3; nenhuma carta de visita/contrato/provedor no Help Desk | conforme | aprovado |
| Mesma semente | `test_same_seed_same_agenda_and_fixed_list` | mesma agenda; lista fixa filtra inelegíveis | conforme | aprovado |
| Aviso, início, prazo e opção automática | `test_warning_start_decision_and_automatic_default` | 4/6/9; resposta antecipada recusada; `wait_power` automático | conforme | aprovado |
| Queda de energia | `test_power_outage_blocks_fixes_until_power_returns` | correção recusada até o tick 12 | `power_outage` com `until=12` | aprovado |
| Atestado | `test_sick_leave_releases_work_keeps_deadlines_and_returns_after_12` e `…never_removes_the_only_specialist` | prazo 48 mantido, volta em 18; caos sem cobertura → carta ignorada | conforme | aprovado |
| Escolha e restauração | `test_group_notice_answers_both_and_choice_survives_restore` | mesmo estado após restaurar, segunda resposta recusada | blocos idênticos | aprovado |
| Dois eventos na mesma fixture, opção desconhecida, contagem fechada | `test_two_events_on_one_fixture_and_unknown_option` | 422 na opção; total de casos inalterado | conforme | aprovado |
| Integração, fechamento do mês, diretor, segunda-feira | 3 testes dedicados | efeitos da tabela acima | conforme | aprovado |
| Opção na API | `test_api_start_option` | 422 em modo sem a capacidade; cartas ocultas antes do aviso | conforme | aprovado |
| Fluxo no navegador | `e2e/technical-investigation.spec.ts` (2º teste) | catálogo → aviso → decisão → “Escolha:” | aprovado | aprovado |
| Correlação, reteste, recusa, precisão/cobertura | testes de M02 | ver [M02](../M02/README.md) | conforme | aprovado |

### Balanceamento observado (Help Desk, 8 sementes, estratégia de referência que deixa toda carta na opção automática)

| Reação | Sem imprevistos | Com imprevistos |
| --- | --- | --- |
| a cada tick | 8/8 · 8/8 · 8/8 | 8/8 · 7/8 · 8/8 |
| a cada 3 ticks | 8/8 · 8/8 · 8/8 | 8/8 · 8/8 · 6/8 |
| a cada 4 ticks | 8/8 · 8/8 · 0/8 | 8/8 · 8/8 · 0/8 |

(estagiário · padrão · caos). Os imprevistos acrescentam pressão sem tornar o turno impossível; decidir as cartas (em vez de deixá-las no automático) é a margem do jogador.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest tests -p no:cacheprovider -q --cov=app --cov-fail-under=74` | ver [M02](../M02/README.md) (execução conjunta) |
| `frontend/` · `npx playwright test e2e/technical-investigation.spec.ts` | 2 aprovados |

## Evidências visuais

| Cena | Inglês | Português |
| --- | --- | --- |
| `event` — Fechamento do mês aberto para decisão, prazo 08:45, sob a barra superior | [event.png](../../../../docs/screenshots/modos/help_desk/event.png) | [event-pt.png](../../../../docs/screenshots/modos/help_desk/event-pt.png) |

## Pendências registradas

- **Laboratório de causa compartilhada (lição da Academia):** depende da Academia de suporte prevista em B05/M11; o motor (`correlation.py`) já suporta a investigação sem onda. Fica para a entrega da Academia.
- **`open_investigation {ticket_id}` na fila livre e contato em lote:** só fazem sentido em modos com fila livre correlacionável (M04/M05/M08). A sugestão já é calculada e exibida em M02; o comando será exposto quando um modo declarar a capacidade.
- **Sinais físicos das cartas no escritório** (iluminação de emergência, recepção cheia): hoje a consequência aparece no banner, na fila, no registro e na equipe (técnico ausente, reservado). Efeitos de cena ficam para o passe visual de Q01.

## Parecer

**Validada com pendências registradas.** Correlação e baralho funcionam no servidor, sobrevivem a salvar/restaurar, respeitam as contagens fechadas e aparecem na interface nos três idiomas.
