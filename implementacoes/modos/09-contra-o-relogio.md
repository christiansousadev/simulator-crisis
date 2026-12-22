# M09 · Contra o Relógio

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada (local, 22/12/2026 · [relatório M09](../../audits/reports/implementacoes/M09/README.md))** · **ID** `M09` · **mode_id** `time_attack`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Experiência e dependência

O expediente termina ao meio-dia e a equipe precisa liberar as operações da manhã. Na mesma onda, uma caixa não consegue vender, a impressora parou e alguém pede acesso ao ERP. O jogador decide em que ordem responder, quem precisa de um especialista e qual atendimento pode aguardar. Uma partida curta permite repetir o desafio e comparar estratégias com a mesma sequência.

Implementar depois da [M01 · Central de Suporte](01-central-de-suporte.md) e reutilizar seu catálogo, níveis de atendimento, tempos de trabalho, respostas simuladas e confirmação. A campanha, os cenários e o sandbox clássico conservam seus relógios e objetivos. Neste modo contam os fechamentos confirmados, os prazos e o tempo simulado restante.

## Duração e dificuldade

Iniciar por `POST /api/modes/start` com `mode_id=time_attack`. Preparar a primeira onda no tick 0 em pausa. A partida vai das 08h às 12h, com 48 ticks de cinco minutos simulados, ou 4min48s em 1× sem pausas. Exibir tempo restante, meta, P1 pendentes e a próxima onda. A pausa, as velocidades 1×, 2× e 5×, as quedas de conexão e a troca de aba seguem a política comum. O relógio do navegador nunca calcula o placar.

| Dificuldade | Casos por onda | Total | Pessoas disponíveis | Mínimo de fechamentos | SLA mínimo |
| --- | ---: | ---: | --- | ---: | ---: |
| `intern` | 2 | 8 | 2 N1, 1 N2, 1 N3 | 6 | 70% |
| `standard` | 3 | 12 | 1 N1, 1 N2, 1 N3 | 10 | 80% |
| `chaos` | 4 | 16 | 1 N1, 1 N2, 1 N3 | 14 | 85% |

### Quatro ondas fixas

Usar os IDs e os prazos de M01. Selecionar as duas, três ou quatro primeiras colunas de casos conforme a dificuldade. Cada ocorrência recebe um ID próprio. A semente varia os nomes fictícios e a ordem de apresentação dentro da onda, preservando a distribuição e os tempos. O contrato de dificuldade é versionado para comparar partidas.

| Tick · hora | Caso 1 | Caso 2 | Caso 3 | Caso 4 |
| --- | --- | --- | --- | --- |
| 0 · 08h00 | `sales_terminal` | `print_queue` | `erp_profile` | `account_access` |
| 10 · 08h50 | `sales_outage` | `slow_device` | `finance_network` | `print_queue` |
| 22 · 09h50 | `finance_network` | `account_access` | `company_network` | `slow_device` |
| 34 · 10h50 | `sales_terminal` | `erp_profile` | `print_queue` | `sales_outage` |

A última onda tem 14 ticks até o limite. A fila anterior continua ativa. Gerar as ondas somente uma vez e suspender as chegadas aleatórias do modo clássico. Em `intern`, exibir uma sugestão de nível por caso. Em `standard`, mostrar o tempo estimado após a triagem. Em `chaos`, apresentar duração e impacto após o primeiro contato. Exibir o prazo vigente em todos os níveis. A dificuldade não altera a velocidade das animações.

## Regras da partida

1. Exibir o conteúdo da onda ao ser liberada. Antes disso revelar somente seu horário e volume. Permitir ordenar por risco de atraso, tempo de serviço conhecido, nível e prioridade. Manter o foco no item selecionado quando a fila mudar.
2. Usar `triage_ticket` e uma comunicação válida de M01 para registrar o primeiro contato. Os prazos começam na entrada, inclusive durante espera. Rebaixar a prioridade visual de um P1 não altera seus limites ou o peso no placar.
3. Distribuir trabalho com `assign_ticket`, `start_work` e `escalate_ticket`. Cada pessoa executa no máximo uma tarefa de cada vez. Um N3 ocupado com uma tarefa simples pode deixar uma interrupção de vendas na fila. Nenhum atendimento termina só porque o contador visual chegou a zero.
4. Usar `apply_solution` com as durações de M01. Uma solução inadequada custa o tempo da tentativa e, ao ser rejeitada, devolve o caso para `triaged` com prazo original. Apenas a confirmação interna fecha e credita o caso. Responder de novo preserva a hora do primeiro contato e não gera pontos extras.
5. Processar os eventos com vencimento no tick 48, inclusive confirmações, antes de congelar o estado e calcular o resultado. Um atendimento ainda em `resolved` com confirmação prevista em 49 continua pendente. Não adiantar eventos futuros para ajudar o jogador.

### Exemplo para verificar o balanceamento

No tick 10 chega `sales_outage`. Com primeira resposta em 11, início da solução no mesmo tick, três ticks de serviço e confirmação em 15, o chamado P1 cumpre os dois prazos. Se a equipe só puder iniciar no tick 13, a confirmação em 17 ainda vale um fechamento, porém atrasado. A decisão aparece detalhada na revisão da partida.

## Resultado e pontuação

Encerrar antecipadamente quando as quatro ondas tiverem chegado e todos os casos estiverem em `closed`. Caso contrário encerrar no tick 48. A vitória exige o volume mínimo da tabela, o SLA mínimo comum sem arredondamento e todos os P1 fechados. SLA sem amostra não cumpre a meta. Qualquer condição ausente é derrota. Mostrar a causa mesmo quando a pontuação for alta.

Calcular uma única vez no resultado final. Exibir a estimativa durante a partida.

| Parcela | Regra |
| --- | --- |
| Atendimento | P1 vale 120, P2 vale 80, P3 vale 50, P4 vale 30. Usar a prioridade efetiva do servidor. Fechado no prazo vale o total, fechado fora do prazo vale a metade. Os demais valem zero. |
| Qualidade | Descontar 15 por reabertura confirmada. Não cobrar por rejeição de comando inválido. |
| Tempo | Somar `10 × (48 − tick_final)` apenas em vitória com todos os casos fechados. |
| Total | `max(0, atendimento − descontos + tempo)`, sem crédito repetido por ID. |

Em `intern` há um P1, três P2, dois P3 e dois P4. Oito casos no prazo, encerramento em 42 e nenhuma reabertura rendem `120 + 240 + 100 + 60 + 60 = 580` pontos. Comparar apenas vitórias na mesma dificuldade, semente e versão de regras. Desempatar por mais fechamentos no SLA, menos reaberturas e menor tick final, nessa ordem. Se persistir, compartilhar a posição. Repetir cria nova partida com a mesma semente e novo `run_id`. Usar a liquidação comum de carreira uma vez por partida elegível.

## Estado, servidor e interface

- Criar `backend/app/engine/support/modes/time_attack.py`. Em `backend/app/engine/simulator.py`, selecionar esta regra pelo modo e preservar as condições originais de fim das demais partidas. Usar `backend/app/core/runtime.py` para o sorteio por partida e `backend/app/api/v1/saves.py` para salvar ou retomar.
- Guardar em `mode_state` a versão do roteiro, duração, metas, cursor da próxima onda, IDs emitidos por onda, tick de término, motivo e parcelas do resultado. Referenciar os registros comuns de M01 para prioridade efetiva, respostas, tentativas e confirmações. Restaurar também tarefas pendentes. Evitar recalcular uma onda já emitida ou uma recompensa já registrada.
- Usar `POST /api/support/commands` e o envelope comum `{command_id, run_id, expected_revision, action, payload}`. Nenhuma ação exclusiva é necessária. O servidor valida conta, revisão, modo, ID já emitido, nível, disponibilidade e transição do chamado. Recusar ações após o término e qualquer tentativa de definir o tempo, a prioridade efetiva, a pontuação ou a confirmação pelo cliente.
- Publicar em `support` o tick restante, a próxima onda, total liberado, metas, pendências P1, estimativa de pontos e, no final, o resultado consolidado. Registrar liberações de ondas, falhas de SLA, fechamentos, reaberturas e fim com tick e IDs. Nunca transmitir soluções privadas ou os próximos casos.
- Adaptar `frontend/src/components/layout/Topbar.tsx`, `frontend/src/components/common/ObjectiveTracker.tsx` e `frontend/src/components/modals/PostMatchDebriefModal.tsx`. Consumir o relógio do suporte via `frontend/src/hooks/useSimulationSocket.ts`. Manter a conversão clássica em `frontend/src/utils/officeClock.ts` isolada do novo contador.

## Direção visual e sonora

Uma faixa de quatro marcas avança com o turno. Ao chegar uma onda, os novos cartões entram em sequência breve, sem deslocar o botão que está sob o cursor. Nos últimos seis ticks, mostrar texto com os minutos restantes e o número de pendências críticas. Tocar um único aviso opcional ao cruzar esse limite. A leitura por tecnologia assistiva anuncia marcos e resultado, sem recitar os segundos.

Em `frontend/src/components/office/OperationsWall.tsx`, atualizar o painel de atendimento. Alternar gestos de escuta, digitação, pausa e confirmação no elenco de `RosterDirector.tsx`. Agrupar reações em 5× e cancelar efeitos atrasados na retomada. Em movimento reduzido, manter indicadores estáticos e a mesma informação textual. Reutilizar o escritório e a sala de servidores fixos, sem construção nem edição do ambiente.

## Testes de aceite

Usar a semente de teste `909`, relógio controlado e o mesmo roteiro de comandos por tick. Criar `backend/tests/test_support_time_attack.py` e `frontend/e2e/support-time-attack.spec.ts`.

| Dado (Given) | Quando (When) | Então (Then) |
| --- | --- | --- |
| Partida padrão no tick 9 | Avançar para 10 e restaurar o salvamento do tick 10 | A fila já recebeu seis IDs únicos e a próxima onda é em 22 |
| Fila vazia no tick 8 | Todas as tarefas atuais foram confirmadas | A partida aguarda a segunda onda e não liquida resultado |
| P1 de 10 respondido em 11 | Confirmar em 16 e repetir o teste em 17 | Vale 120 em 16 e 60 em 17 |
| Mesmo roteiro de ações | Jogar em 1×, 2×, 5× e incluir pausas | Resultado e tick final idênticos, sem bônus de tempo real |
| Duas soluções terminam em 47 e 48 | O servidor atinge 48 | A primeira confirmação entra no resultado e a segunda fica pendente |
| Metas numéricas atingidas com um P1 aberto | A contagem termina | Derrota com o ID crítico e bônus de tempo zero |
| Exemplo de oito casos no prazo | O último fecha em 42 | A partida encerra uma vez com 580 pontos, inclusive após reconexão |
| Duas contas e uma partida encerrada | Reenviar comando antigo e tentar fechar caso de outra conta | Sem mutação adicional ou exposição de dados |

Exercitar também o limite de SLA exato, a reabertura no último tick, a troca de idioma, a navegação por teclado e a visualização estreita. Conferir se o cronômetro, as metas e o botão da ação principal permanecem visíveis enquanto entram cartões.

## Auditoria e cenas obrigatórias

Seguir o [protocolo de validação](../qualidade/validacao.md). Criar `audits/reports/implementacoes/M09/README.md` com a versão, semente, comandos de teste, tabela de resultados por velocidade e recálculo do placar. Gerar as seguintes imagens em `docs/screenshots/modos/time_attack/` com a mesma situação em inglês e PT-BR. Validar espanhol e documentar o resultado.

| Arquivos | Momento a capturar |
| --- | --- |
| `start.png` e `start-pt.png` | `standard` em pausa no tick 0, quatro horas disponíveis e três casos |
| `rush.png` e `rush-pt.png` | Tick 10, chegada do P1 de vendas com o especialista ocupado |
| `final-minutes.png` e `final-minutes-pt.png` | Tick 42, trinta minutos restantes, ao menos uma pendência |
| `score.png` e `score-pt.png` | Encerramento antecipado, bônus de tempo, SLA, parcelas do total e opção de repetir |

Gravar `audits/reports/implementacoes/M09/evidencias/countdown.webm` mostrando uma onda, a mudança de velocidade e o encerramento. Conferir os links, as imagens, o vídeo e os índices de documentação antes de marcar a entrega concluída.
