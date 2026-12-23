# Relatório de validação · M03 · Suporte Presencial (`field_support`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M01](../M01/README.md) · [B03](../B03/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, após `8a3db5c`; regras `field_support` versão `1.0.0` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright 1.63, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/field_support.py` (visitas, estoque, reposição, cancelamento, objetivos), 4 casos de campo e peças em `cases.py`, guarda de escalonamento durante visita em `run.py`. Cliente: `components/support/FieldPanels.tsx` (despacho, viagem, aba “Campo” com estoque e viagens), integração em `TicketPanel.tsx`, `SupportDock.tsx` e catálogo; atuação da visita em `office/supportRoster.ts` e `behaviour/tasks.ts`; textos EN/PT-BR/ES |
| Compatibilidade | Reaproveita triagem, contato, alocação, energia, prazos, indicadores, saves e histórico de B01–B03; M01 e o clássico sem mudança de regra |
| Fora do escopo | Gesto do solicitante acenando no local (o ator ambiente não é controlado pelo servidor; a confirmação aparece no painel e no registro) |

## Regras implementadas

- Turno de 96 ticks; equipe 1 N1 + 1 N2, uma unidade por viagem. Dificuldades da ficha: 8/12/16 chamados, estoque 3/2/1 por tipo, reposição em 3/4/6 ticks, mínimos 6/10/13 fechados e SLA 70/80/85%, todos os P2 fechados.
- Chegadas: impressora da recepção e monitor de uma estação no tick 0; demais em `floor(72 × i / (N − 2))`, em blocos embaralhados dos quatro casos; estação e rack recebem um dos cinco serviços reais pela semente.
- Casos: recepção/impressão (P3 · N1 · cartucho · 2 + 2), estação/monitor (P3 · N1 · cabo de vídeo · 1 + 2), recepção/leitor (P3 · N1 · leitor reserva · 2 + 3), rack/enlace (P2 · N2 · cabo de rede · 3 + 3). Os relatos são deliberadamente ambíguos (“O balcão da recepção parou”); a pergunta “o que aparece na tela?” revela a peça; o estagiário vê a peça recomendada.
- `dispatch_visit {ticket_id, agent_id, part_id}`: chamado atribuído ao técnico, técnico na base, nível do caso, peça compatível com o local, unidade livre e destino livre; reserva peça, pessoa e destino na mesma decisão. Linha do tempo calculada no servidor: ida → inspeção (1) → reparo (+1 se energia < 20, uma única vez) → teste (1) → `resolved` e confirmação no tick seguinte; volta com a mesma duração da ida. Peça errada: volta após a inspeção, sem consumo, pista registrada, chamado em `triaged`, prazo correndo e sem reabertura.
- `recall_visit {visit_id}` apenas na ida: volta em tantos ticks quantos percorridos (imediata no mesmo tick), destino liberado, peça devolvida na chegada, chamado aberto.
- `order_part {part_id}`: uma encomenda por tipo; recusada se livres + em uso + a caminho já somam a capacidade; entra uma única vez.
- A visita é uma tarefa única do técnico: energia −1 em todos os ticks (ida, inspeção, reparo, teste e volta); o tempo de atendimento do chamado conta até o teste.

## Critérios de aceite (semente 303)

| Dado | Teste | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Um cabo livre e dois despachos concorrentes | `test_two_dispatches_for_one_cable_accept_one` | um aceito, o outro preserva pessoa e estoque | `part_unavailable`; estoque 0 livre/1 em uso | aprovado |
| Ida de 3 ticks cancelada após 1 | `test_recall_on_the_way_out_returns_the_part_after_the_same_distance` | peça volta após mais 1 tick, chamado aberto | volta em 2, peça livre, `triaged` | aprovado |
| Recepção com peça inadequada | `test_wrong_part_at_reception_comes_back_unused_with_the_clue` | retorno sem consumo, pista, prazo preservado | prazo 24, pista `printer_cartridge_empty`, consumo 0 | aprovado |
| Rack com peça certa saindo em 0 | `test_rack_with_the_right_part_confirms_at_9_and_returns_at_11` | confirma em 9, livre em 11 | chegada 3, inspeção 4, reparo 7, teste 8, confirmação 9, base 11; energia 89 | aprovado |
| Reposição pedida, salvar, retomar | `test_restock_once_across_save_and_capacity` | uma unidade, capacidade respeitada | idêntico nas duas linhas | aprovado |
| Restaurar no meio da viagem | `test_restoring_mid_trip_continues_without_double_debit` | mesmo estado, sem débito duplo | blocos idênticos, energia 89 | aprovado |
| Pausa, 5× e movimento reduzido durante a visita | `e2e/field-support.spec.ts` | mesma fase no painel, sem duplicação | tick parado em pausa; fases seguintes em 5×; “A caminho” em PT-BR com movimento reduzido | aprovado |
| P2 confirmado em 96 com técnico voltando | `test_p2_confirmed_at_96_with_the_technician_still_returning_is_a_victory` | vitória | vitória | aprovado |
| Peça incompatível, destino ocupado, nível | `test_incompatible_part_busy_destination_and_tier_are_refused_without_cost` | erro sem custo, destino com horário | `part_not_compatible`, `destination_busy` (livre em 6) | aprovado |
| Rotas | `frontend/src/components/office/supportRoutes.test.ts` | todo par base/mesa → recepção/estações/racks | 6 origens × 11 destinos com caminho | aprovado |
| Gabarito não sai | `test_incompatible…` e projeção | sem `correct` nem tempos de reparo antes da inspeção | conforme | aprovado |

### Balanceamento observado

Estratégia de referência (`support_bot.play_field_tick`): pergunta antes de sair, mas despacha direto quando o local só aceita uma peça (rack); mantém o N2 livre para racks; repõe o que foi consumido. Sementes 303, 7, 2026, 555, 9, 11, 42 e 99:

| Reação | Estagiário | Padrão | Caos |
| --- | --- | --- | --- |
| a cada tick | 8/8 vitórias | 8/8 vitórias (SLA 92–100%) | 7/8 vitórias (SLA 87–94%); semente 555 perde com 80% |
| a cada 2 ticks | 8/8 | 8/8 | 0/8 (SLA 53–80%) |
| a cada 4 ticks | 8/8 | 8/8 (SLA 83–100%) | 0/8 |
| sem perguntar, 1ª peça da prateleira | derrota | derrota | derrota |

A semente 555 do caos vence com a estratégia alternativa (sem reservar o N2: SLA 100%) e a 2026, que perdia sem a reserva, vence com ela (93%): todas as sementes testadas têm estratégia vencedora, mas o caos exige escolher a política certa e reagir a cada tick (uma peça por tipo, reposição em 30 min, um só N2 para racks P2 com 60 min de prazo e 45 min de viagem). Valores da ficha mantidos.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest tests -p no:cacheprovider -q --cov=app --cov-fail-under=74` | 215 aprovados (14 de M03), cobertura 86,9% |
| `frontend/` · `npx vitest run` | 90 arquivos, 820 testes |
| `frontend/` · `npx playwright test e2e/help-desk.spec.ts e2e/field-support.spec.ts` | 6 aprovados |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test capture-field-support` | 3 aprovados (EN, PT-BR, vídeo) |

Percurso exploratório no navegador: console sem erros.

## Evidências visuais

| Cena (1600 × 1000, semente 303, padrão) | Inglês | Português |
| --- | --- | --- |
| `dispatch` — rack de Pagamentos, N2 atribuído, cabo 2/2, 15 min por trecho | [dispatch.png](../../../../docs/screenshots/modos/field_support/dispatch.png) | [dispatch-pt.png](../../../../docs/screenshots/modos/field_support/dispatch-pt.png) |
| `route` — técnica caminhando pelo corredor com a maleta, câmera seguindo | [route.png](../../../../docs/screenshots/modos/field_support/route.png) | [route-pt.png](../../../../docs/screenshots/modos/field_support/route-pt.png) |
| `repair` — agachada diante do rack, dentro da sala, longe da porta | [repair.png](../../../../docs/screenshots/modos/field_support/repair.png) | [repair-pt.png](../../../../docs/screenshots/modos/field_support/repair-pt.png) |
| `return` — chamado confirmado, técnica voltando à base, aba Campo | [return.png](../../../../docs/screenshots/modos/field_support/return.png) | [return-pt.png](../../../../docs/screenshots/modos/field_support/return-pt.png) |

Vídeo: [trip-recall-resume.webm](evidencias/trip-recall-resume.webm) — viagem completa à recepção em 1×, cancelamento da visita ao monitor após um tick, pausa no meio da viagem (energia inalterada) e retomada em 5× até a volta à base. Espanhol verificado pelo teste de textos e pela inspeção do catálogo.

## Observações

- Velocidade de caminhada: em 5× o técnico corre (o trecho de 3 ticks dura 3,6 s), para não ficar atrás das fases do servidor; em 1× caminha e espera no destino.
- O nó lógico de base (`hall-bay`) é publicado no estado; visualmente o técnico sai e volta à própria mesa.

## Parecer

**Validada localmente.** Despacho, estoque, reposição, cancelamento, inspeção, reparo, teste, confirmação e retorno funcionam no servidor e aparecem no escritório com a pessoa certa, no destino real e com a maleta.

## Revisão de 22/12/2026 · despacho e compatibilidade dos saves

O atendimento remoto podia prender um chamado presencial em `in_progress` antes da saída. Uma escalada para N3 também podia torná-lo impossível de atribuir na equipe de N1 e N2. O [motor](../../../../backend/app/engine/support/run.py) passou a exigir `dispatch_visit` para destinos presenciais. A [ficha do chamado](../../../../frontend/src/components/support/TicketPanel.tsx) restringe o seletor de escalada aos níveis superiores da equipe.

[`test_field_work_requires_dispatch_and_an_existing_tier_even_after_restoration`](../../../../backend/tests/test_field_support.py) verificou o chamado T-001. `start_work` retornou `visit_required` e a escalada para N3 retornou `option_unavailable`, preservando a atribuição. N2 foi aceito. O teste restaurou um atendimento antigo sem tarefa, despachou com cartucho e recuperou a visita em andamento. Outra restauração devolveu ao N2 um chamado anteriormente travado no nível ausente.

Os testes específicos do servidor fazem parte da [execução conjunta de B04](../B04/README.md) com 90 aprovações. As capturas anteriores permanecem identificadas pela rodada original.

## Imprevistos presenciais · 22/12/2026

O [servidor de Suporte Presencial](../../../../backend/app/engine/support/modes/field_support.py) passou a aceitar `options.events=true` no avulso. O [teste da API](../../../../backend/tests/test_field_support.py) verificou o início sem revelar cartas futuras e o retorno 422 ao pedir a opção na aula de visita.

| Cenário | Evidência em `test_field_support.py` |
| --- | --- |
| Dificuldades e agenda | Semente 303. A abertura manteve a fila planejada. Os níveis produziram 1, 2 e 3 cartas com 8, 12 e 16 chamados, respectivamente. As chegadas P2 coincidiram com as partidas sem cartas. |
| Mudança, semente 306 em `standard` | O aviso no tick 4 preservou os IDs ocultos. No tick 6, `single_route` enviou A-01 à recepção e à estação. Após restaurar em 11, a segunda saída ocorreu em 12, as confirmações em 13 e 18. Ao fim, cada peça tinha uma unidade consumida e nenhuma reservada. |
| Cancelamento | Chamadas de volta nos ticks 6 e 7 devolveram as duas peças nos ticks 6 e 8. Cancelar no início da segunda etapa em 12 preservou o primeiro reparo e devolveu o cabo no tick 14. Um destino ocupado recusou a rota e manteve disponível a opção de visitas separadas. |
| Equipamento, semente 42 em `chaos` | O último cabo reservado ficou indisponível para T-002, acompanhou o chamado correto após restaurar e voltou uma única vez ao cancelar. Com estoque zerado, o agendamento aproveitou a entrega do tick 11, preservou um único pedido e permitiu concluir o reparo. |

Casos incluídos na [seleção de 95 testes aprovados de B04](../B04/README.md). A auditoria da rodada trata de regras e persistência do servidor.

## Cenas adicionais da revisão integrada · 22/12/2026

| Português | English |
| --- | --- |
| [Duas visitas em uma rota](../../../../docs/screenshots/modos/field_support/office-move-pt.png) | [Two visits on one route](../../../../docs/screenshots/modos/field_support/office-move.png) |
| [Reserva de peça](../../../../docs/screenshots/modos/field_support/equipment-end-of-life-pt.png) | [Reserving a part](../../../../docs/screenshots/modos/field_support/equipment-end-of-life.png) |
| [Qualidade e produtividade após a rota](../../../../docs/screenshots/modos/field_support/route-team-pt.png) | [Team quality and productivity after the trip](../../../../docs/screenshots/modos/field_support/route-team.png) |
