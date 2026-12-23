# Relatório de validação · B04 · Correlação de chamados e eventos de operação

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M02](../M02/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo da rodada de 21/12/2026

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
- 1/2/3 cartas em `intern`/`standard`/`chaos`, horários candidatos 0, 24 e 48 (+6 para que a primeira decisão nunca coincida com a abertura). O gerador aceita uma lista fixa em testes. As edições atuais de M12 não usam cartas adicionais. Cartas que exigem sistemas ausentes (visitas, estoque, contratos, provedor) são descartadas antes do sorteio.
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

## Pendências da rodada inicial e revisão de 22/12/2026

A primeira rodada registrou três pendências de integração. A revisão encontrou as seguintes implementações.

| Pendência de 21/12 | Evidência de 22/12 |
| --- | --- |
| Laboratório da Academia | [`academy.py`](../../../../backend/app/engine/support/modes/academy.py) inclui `academy_diagnosis`. [Os testes da Academia](../../../../backend/tests/test_academy.py) cobrem cinco relatos sobre banco de dados, a substituição do caso da folha por uma falha local na segunda rodada e a explicação `lesson_lookalike` quando a pessoa recusa a solução coletiva. |
| Fila livre e contato em lote | [M01](../M01/README.md) integra `open_investigation`, `link_incident`, `unlink_incident` e `publish_group`. O teste de destinatários em [`test_help_desk.py`](../../../../backend/tests/test_help_desk.py) verificou contato seletivo sem fechamento e recusa integral de listas duplicadas ou com vínculo desfeito. |
| Sinais físicos dos imprevistos | [`supportEvents.ts`](../../../../frontend/src/components/office/supportEvents.ts) alimenta `LightingDriver.tsx` e `ReceptionLobby.tsx`. A queda aciona luz de emergência enquanto a carta estiver aberta, durante o bloqueio ou na tarefa `backup_power`. A integração e o retorno de férias ocupam até dois assentos existentes. A saída acompanha o fechamento individual. A verificação desta linha foi feita por leitura de código e dos [testes do cliente](../../../../frontend/src/components/support/support.test.ts). |

### Execução direcionada do servidor

Windows, Python 3.12.5, base `0e98af6` com alterações locais. Reprodução a partir de `backend/` em ambiente virtual ativo com diretório temporário exclusivo para `--basetemp` nesta rodada.

```sh
python -B -m pytest -q -p no:cacheprovider --tb=short \
  tests/test_events_deck.py tests/test_academy.py tests/test_help_desk.py \
  tests/test_technical_investigation.py tests/test_field_support.py tests/test_night_shift.py
```

Resultado de **90 testes aprovados em 2,12 s**. Os relatórios M01 a M04 remetem a esta execução. Parte dos casos também integra a seleção de [B01](../B01/README.md), portanto as contagens se sobrepõem. Os [testes do baralho](../../../../backend/tests/test_events_deck.py) cobrem elegibilidade, decisão automática, bloqueio de energia, retorno de ausência, recuperação após salvar e duas confirmações individuais de integração.

### Ampliação do baralho em 22/12/2026

O [catálogo](../../../../backend/app/engine/support/events.py) passou a atender doze tipos de imprevisto em quatro modos avulsos. A Central continua com oito tipos, escolhas nos ticks 6, 30 e 54 conforme a dificuldade e repetição por `events_enabled`. A rodada acima precedeu a ativação das demais cartas.

| Escopo | Resultado da revalidação |
| --- | --- |
| [M03](../M03/README.md) · mudança e equipamento | Em `standard`, a semente 306 abriu a rota com T-003 e T-004 no tick 6. O primeiro contato foi registrado para ambos. O mesmo técnico executou os reparos e os solicitantes confirmaram nos ticks 13 e 18. A semente 303 abriu o pedido de cabo de vídeo. Os testes verificaram reserva exclusiva, entrega, cancelamento em ambas as etapas e continuidade após salvar. |
| [M06](../../../../backend/tests/test_isp_support.py) · queda de internet | A carta avisou em 10 e abriu em 12 com prazo em 15. A escolha em 12 produziu a leitura do Norte em 13. A agenda e os chamados coincidiram com a partida padrão. A carta reutilizou inspeções e aguardou um analista livre após a restauração. |
| [M07](../../../../backend/tests/test_managed_services.py) · ameaça de cancelamento | Na revisão do tick 384, conceder crédito ao contrato C-02 pelo painel ou pela carta gerou um único débito de 20.000 centavos. Com 19.999 centavos, o pagamento foi recusado sem fechar a escolha. Prosseguir priorizou gratuitamente apenas o primeiro contato do turno seguinte. O teste que manteve o cliente sem atendimento produziu exatamente um cancelamento. |

Duas seleções adicionais de testes do servidor passaram. A primeira cobriu `test_support_core.py`, `test_field_support.py`, `test_events_deck.py`, `test_academy.py` e `test_night_shift.py`, com **95 aprovações em 6,58 s**. A segunda cobriu os casos das cartas M06 e M07 nos arquivos ligados acima e a transferência de solução no plantão de M10, com **14 aprovações em 1,07 s**. Os resultados se sobrepõem a outras seleções e não representam a suíte integral. As capturas anteriores pertencem à primeira rodada. A validação integrada é registrada em Q01.

## Cenas adicionais da revisão integrada · 22/12/2026

| Português | English |
| --- | --- |
| [Destinatários da comunicação](../../../../docs/screenshots/modos/help_desk/group-notice-pt.png) | [Recipients of the group update](../../../../docs/screenshots/modos/help_desk/group-notice.png) |
| [Chegada de novos funcionários](../../../../docs/screenshots/modos/help_desk/lobby-onboarding-pt.png) | [New hires in reception](../../../../docs/screenshots/modos/help_desk/lobby-onboarding.png) |
