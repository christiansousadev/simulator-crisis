# B02 · Chamados, SLA e indicadores

[Índice](../README.md) · [Motor](01-motor-e-persistencia.md) · [M01](../modos/01-central-de-suporte.md) · [Validação](../qualidade/validacao.md)

**Estado** · Validada em 21/12/2026 ([relatório B02](../../audits/reports/implementacoes/B02/README.md)); espera externa, vínculo a investigação e passagem de turno entram com B04/M02/M04/M06. Estes critérios valem para o atendimento nos jogos M01–M10, inclusive quando iniciados pela carreira ou pelo desafio diário. Usar os objetivos e variações definidos na ficha de cada modalidade.

## O que chega à central

Cada caso tem uma pessoa fictícia, setor, canal (telefone, chat, e-mail ou presencial), relato, impacto conhecido, alternativas disponíveis, categoria, prioridade atribuída e prazos visíveis. Mostrar a diferença entre “não consigo imprimir aqui” e “todos os caixas estão parados” por meio de perguntas. Cargo do solicitante não determina a gravidade.

Usar como catálogo inicial a [tabela de M01](../modos/01-central-de-suporte.md#casos-de-referência). Incluir impressora, acesso à conta, computador lento, perfil no ERP, conexão do financeiro, terminal de vendas, interrupção das lojas e rede da empresa. Cada entrada deve ter IDs estáveis, pistas, pergunta útil, pelo menos uma alternativa plausível, competência exigida, custo em ticks e uma explicação após a decisão. Separar texto localizado da regra. Todos os dispositivos, pessoas e registros são fictícios.

### Prazos a partir da abertura

| Impacto efetivo | Exemplo | Primeira resposta | Confirmação final |
| --- | --- | --- | --- |
| P1 · interrupção geral crítica | Empresa sem rede | 1 tick · 5 min | 6 ticks · 30 min |
| P2 · setor ou fluxo essencial parado | Financeiro isolado | 2 ticks · 10 min | 12 ticks · 60 min |
| P3 · uma pessoa sem alternativa | Computador travado | 4 ticks · 20 min | 24 ticks · 120 min |
| P4 · solicitação com alternativa | Impressora secundária disponível | 8 ticks · 40 min | 48 ticks · 240 min |

Em [M08](../modos/08-sala-de-crise.md) e [M10](../modos/10-sobrevivencia.md), P1 da crise coletiva usa **1/8** para acomodar a validação de estabilidade. Registrar os dois limites na criação. Usar a prioridade efetiva do caso para prazos e pontos. A classificação do jogador organiza a fila. Corrigir a classificação, aguardar resposta, trocar de técnico ou agrupar relatos preserva os limites. Manter separado o índice de disponibilidade dos serviços do clássico.

## Estado e ações

No servidor, guardar `ticket_id`, `case_id` privado, `requester_id`, setor, canal, categoria, prioridade efetiva e declarada, `created_tick`, `response_due_tick`, `resolution_due_tick`, `first_response_tick`, `closed_tick`, `status`, `agent_id`, `incident_id`, escalonamentos, reaberturas, tempo trabalhado, violação, eventos e evidências. Identificar transferências, respostas e cobranças com IDs próprios. Os campos desconhecidos começam nulos. Fila e cartões do cliente derivam da mesma projeção.

| Comando e campos de `payload` | Pré-condição e efeito |
| --- | --- |
| Chegada interna | Gerar um ID único e estado `new`. Mostrar origem, hora e prazos mesmo sem técnico. |
| `triage_ticket {ticket_id, category_id, priority}` | De `new` para `triaged`. Permitir corrigir classificação sem perder histórico nem desfazer trabalho. |
| `publish_update {ticket_id, template_id}` | Registrar comunicação pertinente em chamado aberto. O primeiro contato válido conta como resposta. Repetir a mensagem não rende pontos. |
| `ask_user {ticket_id, question_id}` | Em caso aberto sem outra pergunta, registrar contato e aguardar em `waiting_user`. Em um tick, anexar resposta e voltar ao estado anterior válido. Se a pessoa responsável foi liberada, retomar em `triaged`. Não sobrepor uma intervenção em curso. |
| `assign_ticket {ticket_id, agent_id}` | Reservar técnico disponível para um chamado triado e passar a `assigned`. Mostrar incompatibilidade de competência antes de uma tentativa. |
| `start_work {ticket_id}` | De `assigned` para `in_progress`. Habilitar investigação, encaminhamento ou solução. Um técnico só executa um trabalho por vez. |
| `escalate_ticket {ticket_id, target_tier, reason_id}` | Passar para `triaged` com motivo, pistas e nível mínimo seguinte. Liberar técnico. Não duplicar o chamado. |
| `link_incident {ticket_id, incident_id}` | Vincular à investigação da mesma partida mantendo prazos individuais. Ver [B04](04-correlacao-e-eventos.md). |
| Espera externa autorizada pelo modo | Marcar `waiting_external`, fornecedor e previsão. Liberar a pessoa quando a tarefa permitir. No retorno, reavaliar, retomar em `triaged` ou fazer o reteste previsto. |
| `apply_solution {ticket_id, solution_id}` | Com trabalho iniciado e qualificação suficiente, reservar a duração da solução. Ao terminar, liberar responsável, marcar `resolved` e agendar confirmação. Uma tentativa plausível errada consome o esforço e pode ser recusada. ID inexistente ou ação incompatível é erro de validação sem custo. |
| `confirm_resolution` interno | Um tick após a resolução, o usuário simulado aceita e passa a `closed` ou recusa e retorna a `triaged`. Na recusa, incrementar reaberturas e exibir o sintoma persistente. Impedir confirmação manual, fecho automático por vínculo ou crédito duplicado. |
| `schedule_break {agent_id}` e `handoff_shift {entries}` | Aplicar [B03](03-equipe-e-animacoes.md) e a passagem descrita em [M04](../modos/04-plantao-noturno.md). Preservar prazos durante a troca de turno. |

Não exigir que o jogador espere o fim de uma animação para agir. A ordem é aceita pela revisão de B01. Limitar ações ao que o modo permite, retornar a razão de indisponibilidade e oferecer a próxima decisão válida. Um chamado fechado permanece consultável.

## Contadores e fórmulas

Considerar o conjunto de IDs únicos da partida ou do recorte declarado. Para um turno isolado, contar os fechados no turno e os vencidos ainda abertos no limite. Para o acumulado recalcular com IDs distintos, sem somar percentuais diários. Comparar frações sem arredondar. Para exibição usar uma casa decimal e mostrar sempre o numerador e a amostra. Denominador zero gera `null` com “Sem amostra” e não cumpre um requisito mínimo.

- **Primeira resposta** é o primeiro `ask_user` ou `publish_update` válido, incluindo comunicações coletivas explicitamente entregues aos IDs abrangidos. Triagem e alocação não respondem ao usuário.
- **SLA de atendimento** = 100 × fechados que cumpriram ambos os prazos ÷ (fechados + abertos com pelo menos uma violação). Prazo cumprido inclui o tick limite. A primeira violação ocorre quando o contador ultrapassa o limite sem ação válida. Uma violação passada continua registrada mesmo se o caso for encerrado depois. Cobrar a penalidade de violação apenas uma vez por ID.
- **Backlog** é a quantidade ainda fora de `closed`, inclusive confirmações, com subconjunto vencido. Mostrar o caso mais antigo, a distribuição P1–P4 e o volume por técnico. Ordenar por prazo pendente mais próximo, prioridade, chegada e ID.
- **TME** em minutos = 5 × média de `first_response_tick − created_tick` entre respondidos. **TMA** em minutos = 5 × soma dos ticks de atendimento ativo nos fechados ÷ fechados. Excluir espera e pausa. Apresentar também tempo total médio até confirmação incluindo esperas. Uma intervenção compartilhada tem um registro de esforço, repartido entre os vinculados para que a soma de trabalho não se multiplique.
- **FCR** = 100 × fechados no primeiro contato sem transferência, escalonamento, segunda tentativa ou reabertura ÷ fechados. **Reabertura** = 100 × chamados com recusa ÷ chamados com ao menos uma confirmação processada. Mostrar também o total de recusas.
- **CSAT** é a média da nota de cada confirmação positiva. Começar em 100, descontar 15 por primeira resposta tardia ou ausente, 25 por fechamento tardio, 10 por recusa e 5 por escalonamento inadequado comprovado pelo caso. Limitar cada nota a 0–100. Um encaminhamento necessário não reduz a nota. Estes fatores explicam satisfação e não repetem multas de SLA.
- **Produtividade** = fechamentos creditados ao responsável final ÷ horas em serviço. Conservar ajudantes no histórico. **Qualidade** = proporção dos seus fechamentos no SLA sem reabertura. Exibir ao lado de energia, carga e pausas para contextualizar o volume. Prestígio, moral, confiança e estabilidade de modos específicos permanecem separados do CSAT.

### Exemplo para teste unitário

Abrir quatro casos no tick 0. No tick 14, A é P1 respondido em 1 e fechado em 6. B é P2 respondido em 3 e fechado em 11. C é P2 respondido em 2 e continua aberto. D é P4 respondido em 4 e aguarda o fornecedor. Sem recusas ou transferências, A e B receberam 100 e 85. O SLA é 1/3 (33,3%), o CSAT é 92,5, o TME é 12,5 minutos e o backlog é 2, um vencido. Fechar C no tick 15 mantém o denominador 3. Pausar e restaurar no tick 14 deve reproduzir esse resultado.

## Aceite

Testar os oito estados, transições recusadas, duas atribuições concorrentes, prazos no limite e no tick seguinte, múltiplas violações do mesmo chamado, amostra vazia, caso reaberto e intervenção coletiva. Validar na interface que o mesmo ID não aparece em duas filas ativas. Capturar a fila e o resumo com os mesmos totais do servidor. Registrar sementes e valores observados conforme o [protocolo](../qualidade/validacao.md).
