# M04 · Plantão Noturno

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada (local, 22/12/2026 · [relatório M04](../../audits/reports/implementacoes/M04/README.md))** · **ID** `M04` · **mode_id** `night_shift`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Objetivo da entrega

Implementar após [M01](01-central-de-suporte.md), [M02](02-investigacao-tecnica.md) e [M03](03-suporte-presencial.md). No turno das 22h às 06h, uma equipe reduzida recebe uma pendência, investiga um alerta coletivo, atende uma visita e deixa o trabalho organizado para a manhã. O jogador precisa escolher quando chamar o especialista e quando liberar alguém para descansar.

A partida abre pausada na passagem de turno. Mostrar a escala, o histórico herdado, os compromissos e as metas. Uma noite corresponde a 96 ticks. Calcular a hora exibida com `(1320 + 5 × tick) mod 1440` em minutos. A data avança uma vez no tick 24. Não usar o relógio civil da máquina para disparar eventos.

## Dificuldade e equipe

Um N1 e um N2 trabalham presencialmente. Um N3 de sobreaviso pode atuar remotamente. Valores sugeridos para o primeiro balanceamento.

| Dificuldade | Energia inicial N1 e N2 | Espera pelo N3 | Acionamentos disponíveis | Chamados extras em ticks | SLA mínimo |
| --- | ---: | ---: | ---: | --- | ---: |
| `intern` | 60 | 1 tick | 4 | Nenhum | 70% |
| `standard` | 40 | 2 ticks | 3 | 18, 54 | 80% |
| `chaos` | 25 | 3 ticks | 2 | 18, 36, 54, 72 | 85% |

O N3 começa com 80 de energia e preserva a energia entre acionamentos. Usar as regras comuns de esforço e descanso. `schedule_break {agent_id}` inicia uma pausa de três ticks de um agente livre na base, com recuperação de 12 por tick até 100. Manter ao menos um técnico presencial de cobertura. Abaixo de 20 de energia, acrescentar um tick ao iniciar uma nova tarefa. Não recalcular o tempo no meio da tarefa.

`page_specialist {reason_id}` consome um acionamento e agenda a chegada do N3 após a espera da tabela. Permitir o acionamento preventivo a partir de um aviso exibido no painel. Recusar repetição durante a espera ou cobertura. Após a chegada, aceitar novos trabalhos por 12 ticks, incluindo o instante de chegada e excluindo o de expiração. Encerrar a cobertura apenas depois da tarefa em curso. Não simular uma caminhada até a sala para o atendimento remoto.

## Roteiro de referência

Usar semente `404`. A quantidade total de chamados é 10, 12 ou 14 conforme a dificuldade. Variar solicitantes e serviços elegíveis com a semente e preservar os marcos do turno.

| Tick · hora | Evento | Decisão e consequência |
| --- | --- | --- |
| 0 · 22h00 | P3 de perfil do ERP em triagem, aberto há seis ticks e já respondido | Confirmar o histórico e usar `erp_profile` de M01. O prazo restante é de 18 ticks. |
| 12 · 23h00 | P4 de impressora com alternativa disponível | Redirecionar remotamente com N1 ou comprometer o tempo do N2 antes do pico. |
| 24 · 00h00 | Cinco relatos de falha de sessão | Investigar a primeira onda de M02. Quatro casos compartilham uma causa e o quinto é local. Acionar N3 a tempo da intervenção. |
| 48 · 02h00 | P2 de conectividade no rack | Despachar N2 pelo percurso de M03 com um cabo disponível. A equipe presencial precisa manter cobertura durante a viagem. |
| 62 · 03h10 | Aviso de instabilidade de vendas | Permitir chamar o N3 preventivamente. O aviso não abre chamado nem pontua. |
| 66 · 03h30 | P1 `sales_outage` | Reconhecer em até um tick, executar o procedimento guiado de M01 e confirmar até 72. Acionar o N3 só agora no caos provoca atraso. |
| 90 · 05h30 | P4 pendente de retorno de um fornecedor fictício | Registrar `waiting_external` e resposta prevista no tick 102, às 06h30. Incluir obrigatoriamente na passagem para a manhã. |

Chamados extras alternam `slow_device` e `account_access` de M01. Nunca adicionar uma segunda onda paralela aleatória. Explicar no resumo se a escala deixou de cumprir um prazo por espera de especialista, pausa mal programada ou demora no diagnóstico.

## Passagem de plantão e resultado

1. Abrir o painel de passagem no tick 84, às 05h00. Listar atendimentos ainda abertos, inclusive os que aguardam confirmação. Permitir revisar as notas e destacar alterações desde a última versão.
2. Enviar `handoff_shift {entries:[{ticket_id, next_owner_id, next_action_id, follow_up_tick}]}` pelo contrato de `POST /api/support/commands`. Oferecer membros fictícios do turno seguinte com nível compatível e ações de catálogo, como retestar, contatar o solicitante ou cobrar o fornecedor.
3. Aceitar uma entrada por pendência da partida com responsável válido. Agendar o retorno entre 96 e 108, respeitando o prazo original quando ainda possível. Para o fornecedor, escolher a ação de cobrança a partir de 102. O servidor anexa prioridade, histórico, último diagnóstico, promessa e prazo restante. Rejeitar duplicatas, referências externas ou ação incompatível.
4. Salvar versões do relatório sem liberar o técnico atual. Ao receber novo chamado, marcar a passagem como incompleta. Retirar do conjunto obrigatório o que fechar. Uma reabertura ou mudança de responsável exige nova revisão do item. Validar a versão final no tick 96 após processar todas as confirmações. O relatório pode ser lido depois da partida, sem avançar o relógio.
5. Vitória exige todos os P1 e P2 fechados no prazo, no máximo duas pendências P3 ou P4 no total, passagem válida para todas elas e SLA igual ou superior à meta. Uma amostra nula não atende ao mínimo. Aguardar o fornecedor dentro do prazo não é atraso. Na derrota, mostrar os requisitos não cumpridos e permitir repetir a noite com a mesma semente.

## Estado, cena e integração

- Registrar em `mode_state` a idade da pendência inicial, a agenda da noite, turnos dos agentes, cobertura remota, cotas restantes, revisão da passagem e relatório final. Aplicar a idade herdada uma única vez. Usar a fila, energia, compromissos e visitas comuns. Validar ações e transições em `backend/app/engine/simulator.py` e `backend/app/engine/staff.py`. Isolar contas e restaurar timers por tick, inclusive pausas e chegadas pendentes.
- Consumir `support` no cliente. Em `frontend/src/utils/officeClock.ts` selecionar o relógio de suporte para este modo e preservar a convenção clássica. Sincronizar barra superior e `frontend/src/components/office/LightingDriver.tsx` com a mesma hora fracionária. Fazer a transição suave da iluminação noturna à alvorada por `lighting.ts`, com texto e indicadores legíveis.
- Em `frontend/src/components/dock/EngineerRosterPanel.tsx` indicar cobertura, energia e horário de retorno. O agente presencial acompanha a tela, alonga os ombros, deixa o posto e vai ao espaço de café existente durante a pausa. Na troca, a equipe da manhã consulta o relatório. Preservar o mobiliário e a sala dos servidores sem construção. Em movimento reduzido mostrar transições de estado, legendas e horários, sem depender de piscadas ou áudio.
- Integrar o relatório final a `frontend/src/components/modals/PostMatchDebriefModal.tsx`. Exibir numeração do dia na virada de data e traduzir os textos e rótulos para inglês, português brasileiro e espanhol.

## Aceite automatizado

| Dado | Quando | Então |
| --- | --- | --- |
| Pendência inicial respondida | Salvar em 10 e retomar | Restam oito ticks para resolução e a primeira resposta permanece registrada |
| Relógio em 23h55 | Avançar em 1× e repetir em 5× | A data muda uma vez e os cinco relatos surgem uma vez em 24 |
| N1 em pausa | Tentar liberar o último presencial | Ação recusada, sem gastar energia ou retirar a cobertura |
| N2 com 19 de energia | Completar uma pausa | Energia 55 e próxima tarefa sem acréscimo por cansaço |
| N3 chamado em 62 no caos | Executar o atendimento P1 a partir de 66 | Chegada em 65, confirmação em 70 e um único acionamento debitado nessa chamada |
| Relatório completo em 89 | Receber a demanda do fornecedor | Relatório incompleto até registrar o compromisso de 102 ou posterior |
| P4 aguardando fornecedor como única pendência | Finalizar com SLA suficiente e críticos no prazo | Vitória se houver passagem válida, derrota se o responsável estiver ausente |

Adicionar os casos em `backend/tests/test_night_shift.py` e `frontend/e2e/night-shift.spec.ts`. Testar em navegador a restauração no meio da madrugada e a edição por teclado da passagem. Comparar os relatórios finais com a mesma semente e ações nas velocidades suportadas.

## Auditoria e capturas de entrega

Aplicar o [protocolo de validação](../qualidade/validacao.md). Criar `audits/reports/implementacoes/M04/README.md` com cronologia observada, escala, acionamentos, métricas e exemplos de passagem aceita e recusada. Gravar a virada de data e a chegada do turno seguinte em `audits/reports/implementacoes/M04/evidencias/`.

Registrar os pares `<cena>.png` em inglês e `<cena>-pt.png` em português em `docs/screenshots/modos/night_shift/`. Validar também espanhol.

- `briefing` — 22h00, pendência e escala.
- `midnight` — 00h00, onda de relatos e iluminação legível.
- `on-call` — 03h30, alerta crítico e cobertura remota.
- `handoff` — compromisso do fornecedor e responsável da manhã.
- `dawn` — 06h00, iluminação de amanhecer e metas finais.

Atualizar os índices e guias afetados depois de validar as evidências reais.
