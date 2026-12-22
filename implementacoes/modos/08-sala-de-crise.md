# M08 · Sala de Crise

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada (local, 22/12/2026 · [relatório M08](../../audits/reports/implementacoes/M08/README.md))** · **ID** `M08` · **mode_id** `crisis_room`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Experiência e dependências

O jogador coordena a resposta a uma indisponibilidade que afeta vários setores. Precisa descobrir quais chamados têm a mesma causa, dividir a equipe e manter as pessoas informadas enquanto o serviço volta. A decisão central é quando deslocar alguém de um incidente ainda em observação para uma nova emergência.

Implementar depois da [M01 · Central de Suporte](01-central-de-suporte.md) e da [M02 · Investigação Técnica](02-investigacao-tecnica.md). O painel de crise clássico continua disponível nos cenários atuais. Aqui a coordenação de incidentes simultâneos, a comunicação e a confirmação com cada solicitante determinam o resultado de um turno próprio.

## Roteiro reproduzível

Valores iniciais para balanceamento. Um turno tem 96 ticks de cinco minutos simulados. O tick 0 prepara os primeiros eventos. O tick 96 só conclui o trabalho pendente e avalia o resultado. Usar as regras comuns de pausa e velocidade. O relógio de uma hora por tick permanece restrito ao jogo clássico.

| Dificuldade | Início dos incidentes em ticks | Chamados por incidente | Líderes habilitados | Primeiro informe até a idade de | Prazo para restaurar cada serviço | Confiança inicial |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `intern` | 0, 36 | 2 | 2 | 4 ticks | 30 ticks | 100 |
| `standard` | 0, 4, 48 | 3 | 2 | 3 ticks | 24 ticks | 90 |
| `chaos` | 0, 2, 30, 50 | 4 | 3 | 2 ticks | 20 ticks | 80 |

Usar as primeiras entradas do roteiro na ordem abaixo. Reservar um único incidente por serviço. Desativar o gerador aleatório de incidentes clássicos nesta partida. Para os três primeiros, usar as causas e pistas correspondentes de M02. Para `srv-notify`, acrescentar um caso de processamento interrompido, com fila crescente, mensagens aceitas e nenhum envio concluído. A correção simulada retoma o processamento. Variar os registros de contexto por semente. Preservar a capacidade simultânea do motor.

Disponibilizar dois N1 para atendimento e um N3 para intervenções, além dos líderes N2 da tabela. Habilitar a liderança somente para os agentes indicados no elenco do roteiro.

| Ordem | Serviço | Sinal ao jogador | Solicitantes afetados em ordem |
| --- | --- | --- | --- |
| 1 | `srv-auth` | Falha de login após uma mudança | Atendimento, financeiro, vendas, diretoria |
| 2 | `srv-payment` | Pagamentos não confirmados | Loja, caixa, cobrança, auditoria |
| 3 | `srv-api-gw` | Portal intermitente | Parceiros, operações, compras, suporte |
| 4 | `srv-notify` | Filas de avisos crescendo | Logística, entregas, comercial, gestão |

Na abertura gerar os dois primeiros chamados. Se houver terceiro e quarto, gerar nas idades 1 e 2. O primeiro tem prioridade esperada P1, o segundo P2 e os demais P3. Exibir sintomas, impacto e setor. Manter ocultas a causa e a associação correta até a investigação. A prioridade do chamado é independente da severidade do incidente.

Preservar os prazos de M01 com uma exceção explícita. O P1 coletivo de M08 tem um tick para a primeira resposta e oito para a resolução confirmada, contados da abertura. A janela maior acomoda a intervenção e os dois ticks obrigatórios de estabilidade. Aplicar a exceção pelo modelo original do caso inclusive quando usado em M10. Vínculos manuais e reclassificação nunca concedem essa extensão. O prazo de restauração da tabela é um objetivo adicional.

## Ciclo de decisões

1. Triar os chamados, comparar sintomas com as evidências de M02 e usar `link_incident`. Aceitar associações plausíveis equivocadas e permitir `unlink_incident` antes da intervenção. Validar IDs e estado no servidor, sem revelar a associação correta nem encerrar ou duplicar um chamado. Exibir os relatos já associados.
2. Designar um líder disponível por incidente com `crisis_assign_lead`. Pode existir um líder por incidente e um incidente ativo por líder. A troca é atômica, preserva evidências e não reinicia prazos. O líder pode investigar o próprio incidente. Impedir sua alocação simultânea em outra frente.
3. O líder reconhece o incidente e publica `investigating`. Exigir ao menos um vínculo válido e o reconhecimento. A equipe investiga, valida o diagnóstico para publicar `identified` e inicia a mitigação para publicar `mitigating`. O jogador escolhe modelos localizados. Exigir essa sequência e fatos verificáveis no servidor. Uma publicação é registrada apenas uma vez por estágio. Nenhum envio é feito a serviços externos.
4. Validar `submit_hypothesis` e reservar o N3 com `apply_runbook` de M02. Observar dois ticks completos de saúde estável após a recuperação. Uma recaída antes do segundo tick reinicia só a contagem de estabilidade. Marcar a restauração no segundo tick saudável, liberar o líder e emitir o comunicado de recuperação automaticamente. Permitir a recuperação técnica mesmo com algum informe ausente. Manter esse histórico para o resultado.
5. Neste modo, iniciar o ciclo de confirmações individuais de M02 após os dois ticks de estabilidade. Aguardar `confirm_resolution` de cada solicitante no tick seguinte. Em caso de rejeição, o chamado volta a `triaged` com o histórico e o prazo original, sem vínculo ativo. Permitir vincular o relato à recuperação correta e realizar novo teste sem aplicar a mitigação novamente.

O primeiro informe conta no prazo se publicado até o limite inclusivo da tabela. No primeiro tick posterior, descontar 10 de confiança uma vez por incidente que perdeu esse prazo. Descontar 15 uma vez por restauração atrasada. Aceitar informe tardio antes da restauração. Para incidentes restaurados sem primeiro informe, registrar a falta e debitar os 10 pontos na restauração caso o débito ainda não tenha ocorrido. A confiança da operação varia de 0 a 100 e é separada do CSAT de cada chamado. A interface mostra o próximo vencimento e a justificativa de cada perda.

### Exemplo de partida

No tick 4 de `standard`, duas pessoas de setores diferentes relatam falhas de pagamento. O primeiro líder já acompanha a autenticação. O jogador designa o segundo, associa um relato e publica a investigação até o tick 7. Se a primeira publicação chegar no tick 8, registrar uma única perda de 10. Se o serviço voltar no tick 26 e permanecer saudável nos ticks 27 e 28, a restauração cumpre o prazo. O chamado P1 ainda pode ter estourado seu SLA individual. Mostrar os dois resultados.

## Encerramento e placar

- Encerrar em derrota imediata se a confiança chegar a zero. No tick 96, processar as confirmações e vencimentos do tick antes da avaliação final.
- Vitória exige todos os serviços restaurados e estáveis, todos os chamados fechados, os três informes registrados em cada incidente e confiança final de pelo menos 50. Finalizar antecipadamente quando todas as ondas já tiverem ocorrido, todos os relatos previstos tiverem chegado e todos os requisitos estiverem cumpridos.
- As demais situações no tick 96 geram derrota. O resumo aponta os requisitos que faltaram, inclusive etapas de comunicação perdidas. Uma partida incompleta ou abandonada não registra vitória.
- Pontos = `100 × serviços restaurados no prazo + 30 × primeiros informes no prazo + 10 × chamados fechados dentro do SLA + confiança final`. Contar IDs distintos e o estado definitivo no encerramento. Exemplo em `standard` com três serviços e três informes no prazo, sete fechamentos no SLA e confiança 90 resulta em 550 pontos.
- Comparar vitórias na mesma versão, dificuldade e roteiro. Desempatar por mais chamados fechados dentro do SLA, depois menor soma das durações até restauração e depois menor tick de conclusão. Empate total compartilha a posição. A liquidação comum de custos, recompensas e XP ocorre uma única vez.

## Integração orientada à implementação

- Criar a regra de modo em `backend/app/engine/support/modes/crisis_room.py`. Iniciar via `POST /api/modes/start` com `mode_id=crisis_room`. Em `backend/app/engine/simulator.py`, usar o ciclo de suporte e adaptar o reconhecimento, a triagem e a mitigação existentes. Manter o registro de cenários clássicos independente.
- Consultar `STATUS_STAGES` e `is_truthful` em `backend/app/engine/war_room.py`. Acrescentar as pré-condições deste modo sem alterar a tolerância do painel clássico. Desligar neste modo a agenda clássica de mensagens por hora. Evitar disparar em duplicidade os efeitos financeiros, de reputação e de resposta de `post_status_update`.
- Persistir em `mode_state` o roteiro versionado, cursor de entradas, confiança e por incidente os IDs de serviço, líder e chamados, tick inicial, prazos, estágio, ticks dos informes, início da mitigação, ticks saudáveis consecutivos, restauração e marcas de penalidades já aplicadas. Usar referências aos registros de M01 e M02. Preservar em salvamento o sorteio de causas e os eventos futuros. Nunca expor respostas privadas no estado público.
- Usar `POST /api/support/commands` com `command_id`, `run_id`, `expected_revision`, `action` e `payload`. Para `crisis_assign_lead` exigir `incident_id` e `agent_id` pertencentes à partida, líder disponível e incidente ativo. A primeira designação válida registra o reconhecimento. Para `publish_update` de crise exigir `incident_id` e `template_id`, com estágio derivado do modelo. O informe coletivo não substitui o contato individual de M01. Rejeitar ações fora do modo, versões obsoletas e alterações após o fim. Um reenvio idêntico retorna o resultado original.
- Emitir na telemetria `support` as trocas de líder, vínculos, informes aceitos, vencimentos, recaídas e restaurações com IDs, tick e motivo. A tela final deriva a linha do tempo dos eventos do servidor.

## Interface, animação e acessibilidade

Ampliar `frontend/src/components/dock/WarRoomPanel.tsx` e `IncidentsPanel.tsx` com cartões por incidente, estado técnico, líder, contagem de relatos, informes e prazos independentes. Em `frontend/src/components/common/ObjectiveTracker.tsx` mostrar confiança, crises concluídas e objetivo pendente. Exibir a linha do tempo e os dois tipos de prazo em `frontend/src/components/modals/PostMatchDebriefModal.tsx`.

Usar `frontend/src/components/office/RosterDirector.tsx`, `rosterPlan.ts` e `OperationsWall.tsx` para mostrar o líder virando-se para a equipe, deslocamento pelos caminhos existentes, breve conversa e retorno à mesa. Variar o início dos gestos entre pessoas. Reduzir o alerta gradualmente ao confirmar estabilidade. Preservar a planta, os racks e a sala de servidores fixa. Nenhum controle de construir, reposicionar ou editar salas. Oferecer foco por teclado, texto junto às cores, atualização acessível de marcos e movimento reduzido via `useReducedMotion`. A lógica depende apenas do servidor.

## Testes de aceite

| Dado (Given) | Quando (When) | Então (Then) |
| --- | --- | --- |
| Dois incidentes simultâneos e um líder ocupado | Dois comandos tentam designá-lo | Uma atribuição válida permanece e nenhum prazo é reiniciado |
| Um chamado de pagamentos vinculado por engano à autenticação | O solicitante rejeita a correção da autenticação | O caso reabre uma vez, perde o vínculo ativo e preserva os prazos |
| Investigação aberta sem diagnóstico | O cliente envia `identified` ou repete o primeiro informe | Não há avanço indevido, duplicação ou prêmio |
| P1 coletivo de 0 respondido em 1 | A recuperação ocorre em 5, fica estável em 7 e a confirmação chega em 8 | O fechamento está no SLA coletivo e uma confirmação em 9 já estaria atrasada |
| Incidente iniciado em 4 no `standard` | O primeiro informe ocorre em 7 ou 8 | Em 7 está no prazo e em 8 há uma única penalidade, inclusive após recarga |
| Um tick saudável após mitigação | O serviço recai e depois fica saudável por dois ticks | O líder só é liberado ao fim da segunda observação válida |
| Serviço recuperado e três solicitações | Só dois usuários confirmam | O terceiro segue pendente e a vitória fica bloqueada |
| Confiança 50, todas as ondas e informes concluídos | A última confirmação chega em 96 | Há vitória única, com a confirmação incluída no placar |
| Todos os relatos resolvidos e um informe obrigatório ausente | Chega o tick 96 | Há derrota com o informe ausente identificado |

Cobrir a regra em `backend/tests/test_support_crisis_room.py` e o fluxo em `frontend/e2e/support-crisis-room.spec.ts`, ambos a criar. Reexecutar os testes da sala clássica, de restauração de sessão e de isolamento entre contas. Verificar as três dificuldades com a semente `808` e guardar os resultados reais.

## Auditoria e cenas obrigatórias

Aplicar [validação comum](../qualidade/validacao.md). Criar `audits/reports/implementacoes/M08/README.md` com a semente, versão, testes, cálculo conferido do placar, linha do tempo e links relativos para as provas. Em `docs/screenshots/modos/crisis_room/`, gerar cada par abaixo com a mesma partida de referência em inglês e PT-BR. Validar espanhol e registrar no relatório.

| Arquivos | Momento a capturar |
| --- | --- |
| `parallel-incidents.png` e `parallel-incidents-pt.png` | `standard` no tick 4, dois incidentes ativos e o segundo sem líder |
| `status-update.png` e `status-update-pt.png` | Diagnóstico confirmado, publicação de `identified` disponível e prazo visível |
| `recovery.png` e `recovery-pt.png` | Serviço restaurado com uma confirmação individual pendente |
| `debrief.png` e `debrief-pt.png` | Vitória com confiança, restaurações, informes, SLA e pontuação |

Gravar `audits/reports/implementacoes/M08/evidencias/coordination.webm` com a troca de foco entre incidentes, deslocamento da equipe e recuperação. Vincular o vídeo e registrar qualquer regressão. Só marcar concluído depois das provas e da atualização dos índices aplicáveis.
