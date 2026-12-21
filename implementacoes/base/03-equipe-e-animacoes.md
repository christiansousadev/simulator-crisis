# B03 · Equipe e animações

[Índice](../README.md) · [Roteiro](../roteiro.md) · [Validação](../qualidade/validacao.md)

**Estado: Validada no escopo de M01** (21/12/2026; visita, plantão e reuniões entram com M03/M04/M05/M08 · [relatório B03](../../audits/reports/implementacoes/B03/README.md)) · **ID** `B03` · IncidentZero — IT Support & Operations Simulator

Esta base liga a escala de suporte às pessoas que o jogador vê no escritório. A primeira entrega deve mostrar um atendimento de [M01](../modos/01-central-de-suporte.md) completo, da solicitação de ajuda até a confirmação. Preparar os mesmos componentes para a visita de [M03](../modos/03-suporte-presencial.md), o plantão de [M04](../modos/04-plantao-noturno.md) e as reuniões dos modos de gestão e crise. Seguir [B01](01-motor-e-persistencia.md) para relógio e persistência e [B02](02-chamados-e-indicadores.md) para as transições dos chamados.

## Escala e autoridade do servidor

Em `backend/app/engine/support/`, criar o domínio da equipe. A escala e o orçamento inicial pertencem a cada modalidade. Preservar o cadastro, a experiência e os campos do clássico em `backend/app/engine/staff.py`. Guardar a equipe comum em `support.agents`, com referências por ID em `mode_state` para situações específicas, como o N3 de sobreaviso. Não duplicar a ficha ao transferir a responsabilidade por um chamado.

| Função | Capacidade padrão | Limite verificável |
| --- | --- | --- |
| N1 · atendimento | Contato inicial, triagem, soluções guiadas, visitas simples | Escala para N2 quando faltam habilitação ou diagnóstico |
| N2 · diagnóstico | Capacidade N1, análise de sinais, correlação, visitas técnicas | Encaminha intervenções reservadas ao N3 |
| N3 · especialista | Capacidade N2, recuperação de serviços, procedimentos de contingência | Depende de cobertura e habilitação para executar a intervenção |
| Coordenador | Prioriza a fila, distribui tarefas e conduz reuniões | Só executa operação técnica com nível e disponibilidade próprios |
| Gerente | Aprova escala, contratação, treinamento e orçamento nas modalidades aplicáveis | Não adiciona um atendente gratuito à escala |

- Separar `tier` técnico, `role` na organização e permissões do cenário. O jogador pode exercer coordenação ou gestão pelo painel mesmo sem um personagem adicional contratado. Em M08 a autorização para liderar uma crise é explícita. Um N3 não assume automaticamente esse papel.
- Cada agente recebe ID estável, nome localizado quando aplicável, função, nível, especialidades, modalidade de trabalho presencial ou remota, estado de escala, energia, referência à tarefa ativa e previsão de liberação. Preservar a identidade ao promover, recarregar ou reencontrar a pessoa em outro turno. Usar os mesmos IDs no retrato, no mapa e na escala.
- Especialidades de suporte sugeridas incluem acessos, estações, redes, aplicações e infraestrutura. O catálogo de cada ação define nível mínimo, especialidade obrigatória se houver e exigência de presença física. Quando a especialidade for apenas recomendada, destacá-la na lista sem impor penalidade oculta. Garantir que os casos obrigatórios tenham pelo menos uma sequência de atendimento viável com a escala oferecida.
- Conservar `SERVICE_COMPETENCY_MAP` e `CORE_COMPETENCIES` do clássico. `srv-auth` mapeia para `auth`, `srv-payment` para `payments` e os demais três serviços para `gateway`. `db` é uma competência válida sem rack exclusivo. Consultar a topologia do simulador para identificar serviços existentes. A sala permanece com cinco racks, refrigeração, paredes e móveis nas posições atuais, sem construção ou edição.

### Ocupação, energia e pausa

1. Validar no servidor a disponibilidade, a habilitação e as restrições de cobertura na mesma transação que atribui o trabalho. Manter no máximo uma tarefa ativa por agente, com `task_id`, fase, início, término e referências ao atendimento. Diferenciar responsabilidade pelo histórico de execução de uma tarefa. Uma espera delegada pode liberar o agente, conforme a regra do chamado.
2. A energia começa em 100, salvo valor explícito do modo, e permanece entre 0 e 100. Debitar uma unidade por tick de trabalho efetivo, inclusive ida, atendimento e retorno de visita. Uma única tarefa com várias fases custa uma unidade por intervalo ocupado. Fila, espera sem execução, ociosidade e jogo pausado não alteram energia.
3. No início de uma tarefa com duração positiva, se a energia estiver **abaixo de 20**, somar um tick à duração e exibir a previsão corrigida antes da confirmação. Em visita, aplicar o acréscimo uma vez ao trabalho no destino. Não reaplicar ao mudar de fase, receber telemetria ou restaurar a sessão. Com energia zero, manter o limite inferior e a mesma regra de duração. Comandos instantâneos continuam instantâneos.
4. `schedule_break {agent_id}` usa o envelope de `POST /api/support/commands`. Aceitar para agente de serviço, livre e em local elegível, respeitando a cobertura do modo. Reservar três ticks, recuperar 12 por tick e liberar ao final. Uma pausa iniciada em 8 com energia 19 produz 31 em 9, 43 em 10 e 55 em 11. Uma visita ao café escolhida pela animação ambiente não recupera energia.
5. Aplicar a ordem de B01. Persistir intervalos já processados, tarefas, pausas e reservas. Na troca de turno, concluir os intervalos vencidos, aplicar as regras de rendição e preservar compromissos. Manter a energia do mesmo agente entre turnos consecutivos, salvo reposição explícita do modo. Bloquear dupla escala, visita remota e segundo comando concorrente usando a revisão da partida.

## Do chamado à cena

Ler [direção de arte](../../docs/art-direction/ART_DIRECTION.md), [animação](../../docs/art-direction/ANIMATION_SYSTEM.md), [comportamento](../../docs/art-direction/BEHAVIOUR_SYSTEM.md) e [arquitetura gráfica](../../docs/art-direction/GRAPHICS_ARCHITECTURE.md). Os caminhos desta seção partem de `frontend/src/components/office/`.

1. Derivar de `useGameStore` a intenção visual por agente, com fase, destino, interlocutor, objeto em uso, início e término. Adaptar `rosterPlan.ts` e `RosterDirector.tsx` mantendo o caminho clássico intacto. Encaminhar os alvos a `behaviour/officeLife.ts`, `behaviour/lifeSim.ts` e `rosterStage.ts`. Um único ator ocupa cada ID. Ao selecionar um técnico, realçar o ator correspondente e oferecer localizar ou seguir, sem tomar a câmera manualmente controlada.
2. Priorizar tarefas, deslocamentos e pausas confirmados pelo servidor sobre passeios e interações ambientais. Cancelar o passeio ao iniciar uma tarefa, liberar reservas e seguir da posição atual. O sistema ambiente tem temporização própria. Congelar o progresso visual das tarefas de suporte quando o jogo estiver pausado, permitindo apenas gestos neutros de repouso. Uma animação nunca decide prazo, recuperação, energia ou satisfação.
3. Usar `waypointGraph.ts`, `officeGeometry.ts` e `behaviour/reservations.ts` para cadeiras, passagens, portas e objetos compartilhados. Respeitar a ordem de desenho de `RosterWalkers.tsx`. Um participante livre cede o ponto a quem atende. Resolver congestionamento visual sem alterar o tempo lógico. Na falta de rota, registrar falha, manter a ação operável pela lista e impedir que o personagem atravesse paredes.
4. Compor a pose em `OfficeWorker.tsx` e `characters/animator.ts`. Aproveitar os alvos de mãos e pés e a cinemática inversa de `characters/rig.ts`. Adicionar somente os acessórios necessários a `characters/CharacterFigure.tsx` e `characters/renderFigure.ts`. Seguir o [registro de ativos](../../docs/art-direction/ASSETS.md) para desenhos originais. Conservar silhuetas arredondadas, comprimento dos membros, escala e aparência estável por ID.

### Sequências observáveis

| Gatilho de jogo | Atuação e interação | Saída da cena |
| --- | --- | --- |
| Solicitação presencial | A pessoa interrompe a digitação, procura o atendente com o olhar, ergue uma mão e aponta a tela. O atendente se vira antes de responder. | Ao reconhecer o pedido, a mão baixa e o usuário espera. Para chamada remota, usar retrato e sinal de contato no painel. |
| Espera e irritação | Alternar apoio entre os pés, consultar o relógio e voltar a olhar a estação. Depois de um atraso confirmado, franzir a testa e cruzar os braços brevemente. | Ao receber uma atualização, orientar-se para quem fala. Evitar repetir a reclamação a cada quadro. |
| Telefone e diagnóstico | Ajustar o headset ou aproximar o telefone da orelha, ouvir, confirmar com a cabeça e registrar uma nota com a mão livre. Alternar `listen`, `phone` e digitação. | Encerrar a ligação, soltar o acessório e retomar a postura antes de outra tarefa. |
| Despacho e caminhada | Olhar para a saída, apoiar as mãos nas coxas, levantar, apanhar a bolsa e sair pela lateral da cadeira. A bolsa acompanha o pulso com pequeno atraso e limita o balanço desse braço. | Desacelerar diante do posto, ajustar os pés e apoiar a bolsa antes da inspeção. |
| Intervenção no rack | Conferir indicadores, agachar dobrando quadris e joelhos, alcançar o cabo no ponto de contato e testar no notebook. Reutilizar `diagnose` com alvos de mão específicos. | O teste confirmado muda o indicador. Em falha, sinalizar o problema e recolher a peça sem gesto de vitória. |
| Confirmação e retorno | O usuário testa, agradece e volta ao trabalho. O técnico recolhe a bolsa e percorre o caminho de volta. | Respeitar confirmação e retorno independentes. Se o técnico já saiu, o agradecimento chega pelo painel. |
| Reunião e ansiedade | Reservar lugares em `HuddleSpace.tsx` ou `BoardRoom.tsx`. Uma pessoa fala e aponta a tela, as demais acompanham. Em crise, mostrar tensão nos ombros, respiração e consulta ao painel. | Um chamado prioritário interrompe a participação elegível. Encerrar a conversa se restarem menos de duas pessoas. |
| Descanso e comemoração | Na pausa, alongar, servir café e beber com a caneca junto aos lábios. Ao confirmar a recuperação coletiva, relaxar os ombros, trocar olhares e aplaudir brevemente. | Devolver o objeto e retomar a escala. Uma comemoração por recuperação, sem interromper outros atendimentos. |

Variar a duração e o início dos gestos com a semente visual por pessoa. Como ponto de partida, reservar 150–300 ms para antecipar um gesto, 200–400 ms para acomodar a pose e cerca de 650 ms para sentar. O olhar antecede a cabeça, depois giram tronco e pés. Calcular a passada pela distância percorrida, mantendo o pé apoiado fixo no mundo. Curvar a trajetória nas esquinas, reduzir os passos na chegada e interpolar a mudança de apoio. Em 5×, encurtar esperas e omitir gestos secundários antes de acelerar a caminhada. Ao retomar uma sessão, reconstruir a fase vigente sem reproduzir todos os gestos passados.

## Som, acessibilidade e desempenho

- Integrar `frontend/src/hooks/useGameAudio.ts`, `utils/sfx.ts` e `utils/foley.ts` sob `frontend/src/`. Sincronizar passos ao contato com o piso, cadeira ao levantar, teclado ao digitar e sinal do teste ao evento confirmado. Respeitar volume, silêncio, espacialização, intervalos e limites de vozes. Consolidar alertas simultâneos por prioridade. Reconexão, restauração, troca de partida e reentrega do mesmo evento começam sem repetir sons antigos.
- Respeitar `frontend/src/hooks/useReducedMotion.ts` e as regras CSS existentes. Com movimento reduzido, apresentar a postura estática correspondente, rótulo de fase, destino e tempo restante. Desativar deslocamento de câmera automático e animações repetitivas. Manter toda decisão possível por teclado e pela lista. Fornecer ícone e texto para estado e urgência e anunciar mudanças relevantes uma vez ao leitor de tela nos três idiomas. Validar sem som.
- Manter o relógio único de `characters/animationClock.ts` e as escritas diretas nos atributos SVG. Evitar renderizações React por quadro ou um temporizador por personagem. Em `frontend/src/store/useGraphicsStore.ts`, respeitar `TIER_BUDGETS` e o ajuste automático. Os valores abaixo registram a referência atual. Reduzir primeiro ornamentos e figurantes. Toda a equipe operacional continua disponível.

| Qualidade | Hz próximo / distante / ocioso | Atualizações por quadro | Figurantes | Detalhe mínimo em px |
| --- | --- | ---: | ---: | ---: |
| `low` | 30 / 12 / 12 | 5 | 3 | 70 |
| `medium` | 60 / 24 / 20 | 8 | 5 | 48 |
| `high` | 60 / 30 / 24 | 12 | 8 | 34 |
| `ultra` | 120 / 60 / 60 | 64 | 8 | 0 |

## Aceite e evidências

| Dado | Quando | Então |
| --- | --- | --- |
| Dois agentes com energia 19 e 20 | Iniciar tarefas de três ticks em 8 | Términos em 12 e 11, energias finais 15 e 17 |
| Pausa iniciada em 8 com energia 19 | Salvar em 9 e restaurar até 11 | Energia 55, um único retorno à escala |
| Mesmo agente escolhido em duas abas | Despachar e pedir pausa na mesma revisão | Só uma decisão aceita, sem reserva residual |
| Técnico em passeio ambiental | Receber um atendimento perto da porta | Abandonar o passeio, liberar lugar e cumprir o novo percurso com um só ator |
| Visita com teste pendente | Trocar 1× por 5×, pausar e reconectar | Mesma fase lógica após sincronização, sem débito duplicado ou confirmação visual antecipada |
| Mesma semente e decisões em qualidade baixa, alta e movimento reduzido | Encerrar a sessão | Mesma fila final, tempos, energia e pontuação |

Estender testes de servidor para escala, limites, simultaneidade e restauração. No cliente, exercitar `characters/characters.test.ts`, `characters/animationClock.test.ts`, `behaviour/lifeSim.test.ts`, `rosterStage.test.ts` e `waypointGraph.test.ts`. Usar `frontend/e2e/animationContract.ts`, `window.__IZ_ACTORS__` e `window.__IZ_FRAME_STATS__` para verificar movimento a 30, 60 e 144 Hz simulados, ausência de deslizamento do pé apoiado e de extensão indevida dos membros. Testar painéis em `frontend/e2e/hud-overlap.spec.ts`.

Seguir [desempenho](../../docs/PERFORMANCE.md) e [validação](../qualidade/validacao.md). Em `frontend/`, comparar antes e depois com `npm run bench -- --scenarios staff-8,staff-max --runs 3` na mesma máquina, resolução e qualidade. Acrescentar uma execução representativa com atendimento de suporte. Registrar FPS, tempos p95 e p99, custo de animação, atualizações adiadas e quantidade de atores. Separar resultados de GPU e renderização por software. Investigar regressões reproduzíveis antes de aprovar.

Criar `audits/reports/implementacoes/B03/README.md` e guardar medições e vídeos em `audits/reports/implementacoes/B03/evidencias/`. Gravar a sequência contínua de atendimento em 1× e 5×, a interrupção de uma rotina e a alternativa com movimento reduzido. Vincular as capturas reais de contato, visita, pausa e reunião às galerias dos respectivos modos conforme forem entregues. Identificar cenas ainda pendentes e atualizar os documentos de direção de arte apenas com o comportamento verificado.
