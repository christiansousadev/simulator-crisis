# Relatório de validação · M04 · Plantão Noturno (`night_shift`)

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M02](../M02/README.md) · [M03](../M03/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21–22/12/2026 · Claude (Opus 5.5) · **Validada** (local) |
| Base e revisão avaliada | Branch `feature/living-office-and-professional-polish`, commits `1d91ce4` (servidor) e `6f48112` (cliente), mais a correção do roteiro de capturas em `b0c5f9f`; regras `night_shift` versão `1.0.0` |
| Ambiente | Windows 11, Python 3.12.5, Node 22.15.0, Chromium do Playwright, 1600 × 1000 |
| Alterações | Servidor: `backend/app/engine/support/modes/night_shift.py`, que compõe as regras validadas de M02 (onda das 00h) e M03 (visita ao rack das 02h) sobre as mesmas chaves de `mode_state`. Cliente: `components/support/NightPanels.tsx` (especialista de sobreaviso, aviso de vendas, editor da passagem, relatório no resultado, briefing e “Dia 2”), aba “Plantão”, N3 remoto fora do escritório e equipe da manhã às 05h30 em `office/supportRoster.ts`, cena noturna no catálogo, textos EN/PT-BR/ES |
| Compatibilidade | M02 e M03 sem mudança de regra. Iluminação noturna pelo relógio do suporte (`sceneHour`). Saves, histórico e carreira (missão `night_handover`) pelos contratos comuns |
| Fora do escopo | Gestos do especialista em casa (ele trabalha remoto e aparece só no painel) |

## Regras implementadas

- Das 22h às 06h, 96 ticks, com mudança de data no tick 24. Equipe: um N1 e um N2 presenciais, com energia inicial 60/40/25 por dificuldade, e um N3 de sobreaviso remoto (energia 80).
- Roteiro:

  | Horário | Evento |
  | --- | --- |
  | 22h00 | Pendência herdada do ERP: aberta há 6 ticks, já respondida e triada, prazo 18 |
  | 23h00 | Impressora |
  | 00h00 | Onda de sessão de M02: 4 relatos compartilhados e 1 local |
  | 02h00 | Rack de M03 |
  | 03h10 | Aviso de vendas, sem chamado |
  | 03h30 | P1 de vendas |
  | 05h30 | Item do fornecedor em `waiting_external`, resposta às 06h30 |

  O padrão tem chamados extras em 18 e 54; o caos, em 18, 36, 54 e 72.
- `page_specialist {reason_id}`: a espera do N3 é de 1, 2 ou 3 ticks, com cota de 4, 3 ou 2 acionamentos. A cobertura dura 12 ticks e termina depois da tarefa em curso. Chamados que ele segura voltam à fila.
- Pausas e visitas exigem alguém presencial cobrindo a mesa. O N3 remoto não faz pausa.
- `handoff_shift {entries}` a partir das 05h00:
  - responsável da manhã D-01, D-02 ou D-03, com nível pelo que o jogador vê: o nível atual ou N3 se o P1 foi declarado;
  - ação compatível com o estado;
  - retomada entre 06h00 e 07h00, nunca antes da resposta do fornecedor nem depois do prazo original.

  A passagem guarda versões e uma marca por entrada. Reabrir o chamado ou trocar o responsável deixa a entrada desatualizada.
- Vitória às 06h00 exige:
  - todos os P1 e P2 no prazo;
  - no máximo 2 pendências;
  - passagem válida para cada pendência;
  - SLA de 70, 80 ou 85%.

## Critérios de aceite (semente 404)

| Dado | Teste (`backend/tests/test_night_shift.py`, 19 testes + E2E) | Resultado |
| --- | --- | --- |
| Abertura às 22h com a pendência herdada | `test_opens_paused_at_22h_with_the_inherited_answered_ticket` | prazo 18, primeira resposta preservada, N3 `on_call` · aprovado |
| Save às 22h50 com a pendência | `test_inherited_ticket_saved_at_10_keeps_eight_ticks_and_its_answer` | aprovado |
| Meia-noite | `test_date_changes_once_at_midnight_and_the_wave_arrives_once` | “Dia 2” uma vez, onda única · aprovado |
| Mesma semente e decisões | `test_same_seed_and_decisions_give_the_same_report` | relatório idêntico · aprovado |
| Pausa do último presencial | `test_last_on_site_technician_cannot_go_on_break` | `coverage_required` · aprovado |
| Caos: acionar em 62 | `test_chaos_page_at_62_arrives_at_65_and_the_p1_closes_at_70` | aprovado; acionar só no P1 perde com `specialist_wait` |
| Cobertura e cota | `test_coverage_window_and_quota`, `test_coverage_ends_only_after_the_task_in_progress` | aprovados |
| Rack com cobertura da mesa | `test_rack_visit_keeps_someone_at_the_desk` | aprovado |
| Passagem antes das 05h e entrada a entrada | `test_handoff_is_refused_before_05h_and_validated_entry_by_entry` | aprovado |
| Passagem completa às 05h25 e item do fornecedor às 05h30 | `test_complete_report_at_89_becomes_incomplete_when_the_vendor_item_arrives` | aprovado |
| Nível do responsável pelo que o jogador vê | `test_owner_level_follows_what_the_player_sees` | aprovado |
| Linhas vencedora e perdedora por dificuldade | `test_each_difficulty_has_a_winning_and_a_losing_line` | aprovado |
| Restauração após a meia-noite, passagem por teclado | `e2e/night-shift.spec.ts` | 2 aprovados |

Balanceamento com a estratégia de referência (`night_bot.py`): vitória nas três dificuldades com as sementes 404, 7 e 1111. No caos, acionar o N3 só quando o P1 chega é derrota. Sem passagem, há derrota em todos os níveis. Sem pausas ainda se vence.

## Execuções

| Comando | Resultado |
| --- | --- |
| `backend/` · `pytest -q -p no:cacheprovider` | 274 aprovados no commit do servidor (19 de M04) |
| `frontend/` · `npx playwright test night-shift` | 2 aprovados |
| `frontend/` · `UPDATE_SCREENSHOTS=1 CAPTURE_EVIDENCE=1 npx playwright test capture-night-shift -g screens` | 2 aprovados (EN, PT-BR), 5,3 min; inspeção em espanhol aprovada na rodada anterior |

As duas primeiras tentativas de captura não terminaram. Uma foi encerrada pelo sistema por falta de memória. A outra falhou porque o roteiro reaplicava as decisões das 03h30. O roteiro foi corrigido (`b0c5f9f`) e a terceira rodada passou.

## Evidências visuais

| Cena (1600 × 1000, semente 404, padrão) | Inglês | Português |
| --- | --- | --- |
| `briefing`: 22h00, a pendência herdada, a equipe reduzida e as metas às 06h00 | [briefing.png](../../../../docs/screenshots/modos/night_shift/briefing.png) | [briefing-pt.png](../../../../docs/screenshots/modos/night_shift/briefing-pt.png) |
| `midnight`: 00h00, “Dia 2”, a onda na fila e o escritório com iluminação noturna | [midnight.png](../../../../docs/screenshots/modos/night_shift/midnight.png) | [midnight-pt.png](../../../../docs/screenshots/modos/night_shift/midnight-pt.png) |
| `on-call`: 03h30, P1 “Todas as lojas pararam” com o N3 online remotamente até 04h20 e o aviso das 03h10 | [on-call.png](../../../../docs/screenshots/modos/night_shift/on-call.png) | [on-call-pt.png](../../../../docs/screenshots/modos/night_shift/on-call-pt.png) |
| `handoff`: 05h30, passagem completa (item do fornecedor com retomada às 06h30) e a equipe da manhã entrando pela recepção | [handoff.png](../../../../docs/screenshots/modos/night_shift/handoff.png) | [handoff-pt.png](../../../../docs/screenshots/modos/night_shift/handoff-pt.png) |
| `dawn`: 06h00, equipe da manhã nas mesas, metas cumpridas | [dawn.png](../../../../docs/screenshots/modos/night_shift/dawn.png) | [dawn-pt.png](../../../../docs/screenshots/modos/night_shift/dawn-pt.png) |

Vídeos: [midnight.webm](evidencias/midnight.webm) mostra a virada de data e a chegada da onda. [morning.webm](evidencias/morning.webm) mostra a passagem salva, a equipe da manhã entrando e o fim às 06h00. Espanhol verificado a 1366 × 768 (“Relevo para la mañana”, “Día 2”) e pelo teste de textos.

## Observações

- O título das metas do briefing dizia “16:00” em todos os modos. Passou a mostrar o horário real do fim (06:00 aqui), correção feita com a M09.
- Às 06h00 a luz ainda é de madrugada: o nascer do sol do relógio do escritório vem depois.

## Parecer

**Validada localmente.** A noite reaproveita as regras validadas de investigação e de visita e acrescenta o sobreaviso remoto, a cobertura presencial, o aviso, o item do fornecedor e a passagem validada no servidor, visíveis no painel, na iluminação e na troca de equipe do escritório nas três línguas.

## Revisão de 22/12/2026 · sobreaviso e passagem

O [motor do plantão](../../../../backend/app/engine/support/modes/night_shift.py) passou a expor vínculo e desvínculo apenas na onda investigável. O N3 de sobreaviso permanece na escala de encaminhamento. A chamada ao especialista continua sujeita à espera e à cota.

| Caso de [`test_night_shift.py`](../../../../backend/tests/test_night_shift.py) | Resultado observado |
| --- | --- |
| `test_on_call_specialist_remains_an_escalation_option` | No início do turno, o N3 estava em `on_call`. A escalada do chamado herdado foi aceita e o requisito passou a N3. |
| `test_night_links_only_the_investigation_wave_and_preserves_the_vendor_handoff` | Vínculo e desvínculo funcionaram na onda do tick 24. O chamado do fornecedor no tick 90 recusou a mesma investigação com `not_in_investigation`. No tick 91, continuava em `waiting_external` com zero recusas do solicitante e permanecia obrigatório na passagem. |

Os testes específicos do servidor fazem parte da [execução conjunta de B04](../B04/README.md) com 90 aprovações. As capturas anteriores permanecem identificadas pela rodada original.
