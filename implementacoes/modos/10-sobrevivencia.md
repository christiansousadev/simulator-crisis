# M10 · Sobrevivência

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada (local, 22/12/2026 · [relatório M10](../../audits/reports/implementacoes/M10/README.md))** · **ID** `M10` · **mode_id** `survival`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Experiência e dependências

A empresa opera 24 horas. Uma fila de solicitações cresce enquanto a equipe tenta restaurar um serviço e uma nova escala se aproxima. Vale gastar o último reforço para liberar o especialista agora ou guardá-lo para a madrugada? O jogador pode encerrar com um recorde ao fim de um turno bem administrado ou arriscar mais uma rodada.

Implementar depois da [M04 · Plantão Noturno](04-plantao-noturno.md) e da [M08 · Sala de Crise](08-sala-de-crise.md). Reutilizar a fila e os tempos de atendimento de M01, o ciclo técnico de M02, o plantão de M04 e a coordenação de M08. Este modo possui continuidade própria. Desabilitar os finais individuais dos modos incorporados e a vitória mensal do sandbox clássico. Preservar as condições originais de todas as demais modalidades.

## Relógio e dificuldade

Iniciar por `POST /api/modes/start` com `mode_id=survival`. Começar em pausa às 08h do dia 1. Cada turno dura 96 ticks de cinco minutos simulados. As escalas começam às 08h, 16h e 00h. Usar tick absoluto para prazos, tarefas e chegadas. Dentro do turno usar índices locais de 0 a 95. O limite 96 liquida os eventos anteriores antes de abrir a próxima escala.

| Dificuldade | Casos comuns por onda inicial | Teto por onda | Primeiro turno com segunda crise | Fichas iniciais | Limite de chamados abertos |
| --- | ---: | ---: | ---: | ---: | ---: |
| `intern` | 2 | 4 | 5 | 3 | 24 |
| `standard` | 3 | 5 | 3 | 2 | 20 |
| `chaos` | 4 | 6 | 2 | 1 | 16 |

Começar com estabilidade operacional 100, limitada ao intervalo 0–100. Mostrar esse indicador separado de CSAT, SLA e saúde dos serviços. Os valores são propostas de balanceamento a validar. O ritmo cresce com o volume da fila, preservando os prazos por prioridade e as velocidades comuns.

## Geração e resposta

1. Em cada turno `s` iniciado em 1, criar quatro ondas nos ticks locais 0, 22, 46 e 72. O tamanho de cada onda é `min(teto, inicial + floor((s − 1) / 2))`. Embaralhar sem reposição dentro da onda os seis casos `print_queue`, `sales_terminal`, `account_access`, `slow_device`, `erp_profile` e `finance_network` de M01. Cada ocorrência tem ID próprio. Não criar uma segunda agenda clássica.
2. Agendar uma crise no tick local 12. A partir do turno indicado na tabela, agendar outra no tick 60. Cada crise efetiva adiciona três relatos, um P1, um P2 e um P3, pelos tempos de entrada de M08. Percorrer os quatro serviços de M08 em ordem circular a partir de `srv-auth` e pular os que já têm incidente ativo. Se todos estiverem ocupados, registrar a saturação e descontar 10 de estabilidade uma vez naquela entrada. Não criar incidente excedente nem acumular ondas adiadas.
3. Usar a liderança, investigação, intervenção, dois ticks de observação, prazo de oito ticks para resolução de P1 coletivo e confirmações individuais de M08. Exigir primeiro informe em até três ticks e restauração em até 24, inclusivos. Aplicar somente as perdas de estabilidade abaixo. A confiança, o placar e o término isolado de M08 ficam desativados.
4. Nas escalas das 08h e das 16h, disponibilizar dois N1, dois N2 aptos à liderança e um N3. Na madrugada, usar a escala e os limites de `page_specialist` e `schedule_break` de M04, com o N2 presencial habilitado para liderar. Avisar sobre a crise quatro ticks antes de cada entrada noturna para permitir a convocação preventiva. Preservar os registros dos agentes que retornam. A energia inicial da madrugada segue a tabela de M04.
5. Cada ficha permite convocar um N2 temporário, sem função de liderança. Manter no máximo um reforço ativo ou a caminho. Ele chega no tick seguinte e aceita tarefas durante 12 ticks, contando o da chegada. Ao vencer o período, terminar o trabalho em curso e bloquear novas atribuições. Se ainda houver caso atribuído sem tarefa ativa, devolvê-lo para redistribuição com evidências e prazo preservados. Não cobrar orçamento ou XP por uma ficha. Repor uma por turno concluído sem novos atrasos de SLA, até o máximo de três.

### Passagem de turno

No tick local 84 sinalizar a troca e permitir preparar `handoff_shift` de M04. Para o turno `s`, agendar retornos no intervalo absoluto de `96 × s` a `96 × s + 12`, respeitando os prazos originais quando possível. Incluir chamados pendentes, líderes, hipóteses, informes devidos e responsáveis da próxima escala. A nota de repasse deve permanecer acessível. Se faltar informação, a troca ocorre com o custo previsto abaixo. Nenhuma pendência desaparece.

Na fronteira, liquidar primeiro as confirmações e os prazos vencidos. Transferir aos substitutos compatíveis as tarefas em andamento pelo tempo restante, sem repetir o consumo inicial. Quando faltar substituto, suspender a tarefa até haver alguém habilitado. Seu SLA continua correndo. Preservar o vencimento do reforço e a estabilidade acumulada de cada serviço. Registrar a passagem uma única vez. Pausar na tela de balanço e oferecer continuar, salvar ou encerrar se elegível. A próxima onda só aparece ao continuar. Retomar o balanço salvo sem reaplicar custos ou reposição.

**Teste isolado da virada, fora da agenda normal.** Um P2 injetado na fixture no tick absoluto 92 conserva o prazo de resolução em 104. A solução iniciada no tick 94 dura quatro ticks. Um substituto habilitado assume dois ticks restantes em 96, o trabalho termina em 98 e o usuário confirma em 99. Um reforço que chegou em 90 aceita sua última atribuição em 101 mesmo após a troca.

## Estabilidade, derrota e recordes

| Evento | Efeito único |
| --- | ---: |
| Chamado ultrapassa seu primeiro limite de SLA, de resposta ou resolução | −8 para P1, −4 para P2, −2 para P3 ou P4 |
| Incidente perde o prazo do primeiro informe ou é restaurado sem ele | −5 |
| Incidente ultrapassa o prazo de restauração | −10 |
| Crise sem serviço livre para geração | −10 |
| Troca de equipe com repasse incompleto e pendência que exige registro | −5 |
| Turno completo sem novos atrasos de SLA e sem pendência P1 | +5 |

Marcar os débitos por ID e motivo. Um chamado atrasado nos dois prazos sofre apenas o primeiro desconto. Usar os limites originais em reaberturas. Aplicar perdas antes dos bônus. Encerrar em derrota se a estabilidade atingir zero ou se a quantidade de chamados em qualquer estado exceto `closed` ultrapassar o limite da dificuldade após processar o tick. Igualdade com o limite ainda permite jogar. Na derrota antes do balanço, não contabilizar o turno incompleto. Mostrar o motivo e o melhor recorde anterior.

A vitória voluntária é possível em qualquer balanço após completar um turno, com estabilidade positiva, nenhum P1 aberto e nenhuma crise ativa. Exibir o que impede o encerramento quando a opção estiver indisponível. Sair para o menu, desconectar ou abandonar não equivale a encerrar com sucesso. Não existe vitória automática por duração.

- Pontuação final = `500 × turnos completos + 10 × chamados fechados no SLA + 50 × crises restauradas no prazo + estabilidade restante`. Exemplo com três turnos, 40 fechamentos no prazo, quatro crises no prazo e estabilidade 75 rende 2.175 pontos.
- Registrar separadamente vitórias voluntárias e derrotas para a mesma dificuldade, versão de regras e semente. Ordenar por mais turnos completos, depois mais pontos, depois menos reaberturas. Empate integral compartilha a posição. Interrupção sem resultado fica fora da classificação.
- A carreira recebe somente a liquidação comum no resultado definitivo. Impedir que balanços intermediários, carregamento de salvamentos e retomadas efetuem novos pagamentos ou somem XP repetido.

## Integração e persistência

- Criar `backend/app/engine/support/modes/survival.py` e selecionar a regra em `backend/app/engine/simulator.py`. Gerar apenas o turno corrente com o gerador da partida em `backend/app/core/runtime.py`. Usar o modelo de sessão em `backend/app/models/session.py` e o fluxo de `backend/app/api/v1/saves.py`.
- Em `mode_state` persistir turno, fase ativa ou de balanço, tick absoluto da origem do turno, cursor das ondas e dos serviços, estabilidade, fichas, reforço, vencimentos, repasse, tarefas suspensas, débitos já contabilizados e contadores cumulativos. Referenciar a fila e incidentes compartilhados. Preservar o estado do gerador aleatório e o resultado de balanços já liquidados.
- Limitar o histórico enviado em `support` aos 50 eventos recentes e aos últimos sete balanços. Manter todas as pendências e os dados necessários para restaurar tarefas, deduplicar ações e auditar o placar. Arquivar registros concluídos fora do estado ativo após consolidar os contadores. Nunca truncar comandos necessários à idempotência. Usar inteiros de 64 bits para ticks e totais no servidor e representação sem perda na interface.
- Usar `POST /api/support/commands` com `{command_id, run_id, expected_revision, action, payload}`. Além das ações comuns, de M04 e de M08, `survival_call_reserve {agent_id}` exige o N2 da reserva disponível, ficha e turno ativo. `survival_retire {shift_index}` exige o balanço vigente e os critérios de vitória. Continuar pelo controle de retomada comum. Validar conta, modo, revisão, fase e regras no servidor. Dois cliques simultâneos nunca gastam duas fichas, duplicam resultados ou iniciam ondas repetidas.
- Publicar em `support` estabilidade e motivos de variação, lotação, tempo do reforço, turno, risco da próxima onda, repasse, metas de encerramento e recorde. Não expor o roteiro futuro completo, dados de outra conta ou o gabarito dos casos.

## Apresentação e animação

Mostrar turno, fichas e estabilidade em `frontend/src/components/layout/Topbar.tsx` e metas em `frontend/src/components/common/ObjectiveTracker.tsx`. Integrar a reserva em `frontend/src/components/dock/EngineerRosterPanel.tsx`. No balanço mostrar o que ficou pendente, quando a próxima onda chega e qual recorde está em jogo. Usar `frontend/src/components/modals/PostMatchDebriefModal.tsx` para o resultado definitivo.

Em `frontend/src/components/office/RosterDirector.tsx` e `rosterPlan.ts`, mostrar a troca com o agente de saída apontando para o monitor enquanto o colega assume. Usar rotas existentes e alternar passadas, olhares e pausas. Acompanhar o dia simulado em `LightingDriver.tsx`. Evitar teletransporte em trocas e repetição acelerada de gestos em 5×. Com movimento reduzido, usar estados estáticos e texto. Manter contraste à noite, operação por teclado e avisos visuais para sons. Preservar a planta e a sala de servidores pronta, sem modo de construção.

## Testes de aceite

Criar `backend/tests/test_support_survival.py` e `frontend/e2e/support-survival.spec.ts`. Usar semente `1010` e relógio controlado. Nas partidas longas usar um roteiro de decisões válidas que resolva os casos, sem ignorar regras de SLA ou de derrota.

| Dado (Given) | Quando (When) | Então (Then) |
| --- | --- | --- |
| `standard` no terceiro turno | Gerar todas as ondas sem saturação | Há 16 casos comuns e seis relatos de duas crises |
| Quatro serviços em crise | Chega mais uma crise | Perdem-se 10 pontos uma vez e não se cria uma quinta crise |
| Última ficha disponível | Duas abas convocam o mesmo agente | Um reforço chega, o saldo fica zero e a outra ação não duplica o efeito |
| Tarefa de quatro ticks iniciada em 94 | Trocar de equipe com substituto | O novo agente conclui em 98 e a confirmação chega em 99 |
| Limite de fila 20 | Um tick termina com 20 abertos e outro com 21 | O primeiro continua e o segundo causa derrota |
| Estabilidade 5 e repasse incompleto obrigatório | O turno termina com bônus potencial | O débito leva a zero e encerra antes de aplicar bônus |
| Balanço salvo com um P1 pendente | Retomar e tentar `survival_retire` | Sem vitória, reposição duplicada ou perda do P1 |
| Balanço válido com um turno concluído | Encerrar e reconectar | Um resultado definitivo, nenhuma onda seguinte e uma liquidação |
| Partida longa sem colapso | Passar pelo tick 720 e simular 100 turnos | Não há vitória clássica, o histórico público permanece limitado e o placar confere |

Validar que uma conta não consiga retomar a partida de outra. Comparar execuções com e sem restauração no turno noturno. Medir tamanho do estado ativo, tempo por tick e memória ao longo da simulação prolongada, investigando crescimento ligado a registros já encerrados.

## Auditoria e cenas obrigatórias

Aplicar o [protocolo de validação](../qualidade/validacao.md). Criar `audits/reports/implementacoes/M10/README.md` com sementes, versões, resultados por dificuldade, curva de estabilidade, cálculo dos recordes e medições dos turnos 1, 10 e 100. Gerar em `docs/screenshots/modos/survival/` os pares em inglês e PT-BR. Registrar também a validação em espanhol.

| Arquivos | Momento a capturar |
| --- | --- |
| `reserve.png` e `reserve-pt.png` | Última ficha disponível e fila com N2 ocupado |
| `night-handoff.png` e `night-handoff-pt.png` | Passagem para a madrugada com uma pendência e prazo original |
| `shift-summary.png` e `shift-summary-pt.png` | Balanço elegível para encerrar, com estabilidade e recorde |
| `retirement.png` e `retirement-pt.png` | Vitória voluntária e parcelas da pontuação |
| `collapse.png` e `collapse-pt.png` | Derrota por lotação com a causa e o limite explícitos |

Gravar `audits/reports/implementacoes/M10/evidencias/shift-change.webm` com a chegada do reforço, passagem de equipe e retomada. Vincular os artefatos verificados aos índices aplicáveis e documentar qualquer falha de continuidade antes de considerar a entrega concluída.
