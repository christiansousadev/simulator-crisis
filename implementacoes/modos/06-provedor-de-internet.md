# M06 · Provedor de Internet

**IncidentZero — IT Support & Operations Simulator**

**Estado: Planejado** · **ID** `M06` · **mode_id** `isp_support`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Experiência proposta

Comandar o centro de operações de um provedor durante um turno de 96 ticks. O jogador distingue uma queixa de Wi-Fi de um rompimento coletivo, orienta a central, despacha a equipe e verifica se cada assinante voltou a navegar. Uma única intervenção pode recuperar um bairro inteiro. Um assinante com dois problemas pode continuar sem acesso depois dessa recuperação.

Requer a fila e o contato de [M01](01-central-de-suporte.md) (`help_desk`), a investigação de [M02](02-investigacao-tecnica.md) (`technical_investigation`) e as visitas de [M03](03-suporte-presencial.md) (`field_support`). Toda a rede é fictícia e simulada no motor do jogo. Usar apenas escolhas do catálogo, sem conexão a equipamentos ou serviços externos.

## Cenário e valores iniciais propostos

- Modelar três áreas disjuntas. Centro atende 300 assinantes (`C001` a `C300`), Norte atende 200 (`N001` a `N200`) e Sul atende 100 (`S001` a `S100`). Cada área possui um ponto de distribuição e um enlace local. Um enlace de trânsito compartilhado alimenta as três áreas. Essa topologia lógica aparece no monitor do escritório.
- Abrir com dois N1 de atendimento, um N2 de diagnóstico, um N3 de operações e uma equipe de campo N2 vinculada a M03. A equipe de campo faz uma visita por vez. Creditar R$ 1.500 para intervenções no início do turno. Folha e receita recorrente ficam fora deste modo.
- Iniciar pausado no tick 0. Gerar `n` relatos individuais nos ticks `floor(72 × i / (n − 1))` para `i` de 0 até `n − 1`, alternando Wi-Fi local instável (P3, N1, 2 ticks de orientação), cadastro pendente (P3, N2, 3 ticks) e dúvida de fatura (P4, N1, 2 ticks). Sortear IDs distintos com a semente, excluindo os reservados aos eventos. Esses casos têm conectividade do enlace preservada. Adicionar os eventos abaixo separadamente.

| Dificuldade | Individuais | Eventos | Total de chamados | Fechados mínimos | SLA mínimo | CSAT mínimo | Máximo de assinante-minutos sem serviço |
| --- | ---: | --- | ---: | ---: | ---: | ---: | ---: |
| `intern` | 6 | A e B | 11 | 9 | 70% | 65 | 18.000 |
| `standard` | 9 | A, B e C | 20 | 17 | 80% | 75 | 30.000 |
| `chaos` | 12 | A, B, C e D | 26 | 24 | 85% | 80 | 36.000 |

### Eventos com sinais observáveis

| Evento | Abertura e evidência | Tratamento esperado |
| --- | --- | --- |
| A · Fibra no Norte | Tick 12, quatro relatos P2 de `N001` a `N004`, perda óptica no ponto Norte, 200 assinantes fora | Confirmar a área, agrupar e enviar uma equipe ao enlace. A visita leva 2 ticks de ida, 3 de reparo e 2 de volta. Custo único de R$ 300. A conectividade volta ao concluir o reparo. |
| B · Defeito na residência | Tick 13, novo P3 de `N005`, equipamento desligado e sem acesso mesmo após A | Guiar o assinante na verificação simulada da alimentação, 2 ticks de N1. Se vinculado a A, exigir reavaliação individual após normalização do bairro. |
| C · Falha de trânsito | Tick 42, seis relatos P1 dos assinantes 011 e 012 de cada área. Enlaces locais normais, 600 assinantes afetados | Acionar contingência N3 em 2 ticks por R$ 600 ou esperar o fornecedor por 8 ticks após abertura da solicitação, sem custo. A espera consome SLA e pode inviabilizar a meta de impacto. |
| D · Falta de energia no Sul | Tick 43, três P2 de `S021` a `S023`, ponto Sul sem energia, 100 assinantes afetados | Despachar equipe com alimentação de contingência. Ida, reparo e retorno em 2, 1 e 2 ticks. Custo de R$ 400. Aguardar retorno antes de aceitar outro despacho. |

## Regras de operação

1. Usar a triagem e os prazos comuns em cada relato. `inspect_segment {segment_id,agent_id}` exige N2 ou N3 livre e 1 tick de trabalho. Revelar o sinal do segmento selecionado com data da leitura. Manter leituras anteriores no histórico. Permitir repetir a inspeção após mudança de sinal.
2. `declare_outage {segment_id,evidence_id}` exige leitura anormal atual e impede duas ocorrências abertas para o mesmo defeito. `link_incident` associa relato de área compatível ao incidente. `publish_update` envia atualização aos vinculados, contando como primeira resposta somente para os efetivamente alcançados. Preservar prazos individuais. Um segundo comunicado não gera bônus nem reinicia o relógio.
3. `dispatch_repair {incident_id,crew_id}` cria uma única missão de M03 com o roteiro e preço do evento A ou D. Em M06 o preço inclui o material e o tempo de reparo já inclui inspeção e teste. A equipe permanece ocupada até voltar à base. `request_recovery {incident_id,method,agent_id}` permite `failover` ou `provider` para C. Exigir N3 livre para iniciar, liberá-lo imediatamente ao delegar ao fornecedor. Recusar duplicidade, combinação incompatível, saldo insuficiente ou equipe ocupada. Cobrar na aceitação, uma única vez por missão. O reparo individual de B segue `apply_solution`.
4. Restaurar o segmento após o trabalho. Verificar os demais segmentos e o equipamento local antes de declarar conectividade. Para cada vinculado, solicitar confirmação interna em 1 tick. Se outra falha de área já identificada ainda interromper o sinal, manter o relato aguardando e retestar assim que o último segmento voltar, antes de marcar `resolved`. O defeito local de B continua sujeito à recusa individual. Fechar apenas com verificação positiva e aceite. Recusa devolve a `triaged` com histórico e prazo original. Para não vinculados, manter acompanhamento individual e oferecer a solução de validação de serviço recuperado. Exibir separadamente recuperação física e total de confirmações pendentes.
5. Medir indisponibilidade por intervalo `[t, t+1)`. Somar `5 × quantidade de IDs distintos sem acesso` após aplicar mudanças em `t`, inclusive para quem não abriu chamado. O tick 96 conclui a última medição e não cria novo intervalo. Um assinante afetado por dois defeitos conta uma vez por intervalo. Disponibilidade percentual = `100 × (1 − impacto / 288000)`. Exibir duas casas e comparar a meta pelo inteiro bruto.

**Resultado** — No tick 96, vencer se todos os limites da linha forem atendidos, todos os segmentos estiverem operacionais e nenhum P1 estiver aberto. Demais resultados são derrota, inclusive SLA ou CSAT sem amostra. Mesmo que o limite de impacto seja ultrapassado cedo, permitir terminar o atendimento. No resumo exibir duração de cada falha, sobreposições descontadas, custo, assinantes ainda afetados, chamados fechados e tempo de primeira comunicação. Permitir repetir a mesma semente.

## Integração e estado

- Em `backend/app/engine/simulator.py`, conectar o controlador `isp_support` à abertura por `POST /api/modes/start`, aos ticks e à restauração. Manter no `mode_state` versionado `segments`, `subscriber_groups`, `local_faults`, `readings`, `outages`, `ticket_links`, `mission_ids`, `pending_recoveries`, `last_measured_tick`, `subscriber_minutes`, `balance_brl_cents` e `charges`. Guardar a agenda privada de eventos no servidor. Salvar referências às missões de M03, sem uma segunda fila de despachos.
- Processar as ações em `POST /api/support/commands` sob a transação do motor. Verificar conta, partida, revisão, idempotência, evidência, vínculo, autorização e custo antes de alterar estado. No canal `support` transmitir sintomas observados, alcance estimado, prazos, andamento e orçamento. Auditar falha, declaração, comunicação, reparo e confirmação com seus IDs. Evitar revelar a causa privada em respostas ou mensagens de erro.
- Em `frontend/src/components/map/ServiceMapView.tsx`, oferecer topologia do provedor apenas neste modo, com legenda textual, navegação por teclado e lista equivalente. Ao selecionar uma área, filtrar relatos e evidências. Em `components/dock/WarRoomPanel.tsx`, mostrar comunicado, destinatários e última atualização. Ligar tipos, comandos e telemetria em `frontend/src/types/game.ts`, `frontend/src/services/api.ts` e `frontend/src/store/useGameStore.ts`.
- Em `frontend/src/components/office/NocRoom.tsx` e `OperationsWall.tsx`, animar indicadores e reação dos operadores à perda e ao retorno do sinal. Coordenar olhar ao monitor, conversa pelo headset e caminhada da equipe à saída com `RosterDirector.tsx` e rotas existentes. Mostrar viagem e retorno no mapa lógico. Usar ícone, texto e mudança de pose em movimento reduzido. Preservar layout, racks e equipamentos originais, sem ferramentas de construção.

## Aceite automatizado

Criar `backend/tests/test_isp_support.py` e `frontend/e2e/isp-support.spec.ts` com semente `606`, relógio controlado e a matriz comum.

| Dado | Quando | Então |
| --- | --- | --- |
| A restaurada em 18 e B ainda ativa até 20, sem outras falhas | Medir os intervalos de 12 a 20 | Impacto de `200 × 6 × 5 + 1 × 2 × 5 = 6.010`, sem duplicar `N005`. |
| C e D simultâneas em `chaos` | Medir o intervalo de 43 a 44 antes dos reparos | Acrescentar 3.000 assinante-minutos por 600 assinantes únicos. |
| C já reparada e D detectada em 44 | Despachar no tick 44 e restabelecer o Sul em 47 | `S011` e `S012` confirmam em 48, no limite P1. A equipe retorna em 49. |
| Quatro relatos vinculados a A | Publicar atualização, despachar e repetir o comando | Quatro respostas, nenhum fechamento imediato, uma visita e R$ 1.200 restantes. |
| `N005` vinculado a A e defeito B ativo | Restaurar o bairro e aguardar a confirmação | Os quatro de A podem fechar. `N005` volta à triagem com o prazo preservado. |
| Missão em curso | Salvar na ida, restaurar e avançar até o retorno | Uma cobrança e a mesma série de impacto e de disponibilidade da partida contínua. |
| Metas de `standard` cumpridas com 30.000 de impacto | Encerrar em 96 e repetir com 30.005 | Vitória no limite e derrota no segundo caso, mesmo se a porcentagem exibida arredondar para o mesmo valor. |

## Auditoria e capturas após implementar

Preencher `audits/reports/implementacoes/M06/README.md` com semente, agenda, métricas calculadas à mão e pelo jogo, testes, cenários de sobreposição e recuperação. Em `audits/reports/implementacoes/M06/evidencias/` gravar comunicação, saída para reparo e recuperação parcial. Atualizar os índices, READMEs e registro de mudanças conforme a [validação](../qualidade/validacao.md).

Em `docs/screenshots/modos/isp_support/` produzir `<cena>.png` em inglês e `<cena>-pt.png` em português brasileiro no mesmo estado. Verificar também espanhol e movimento reduzido.

| Cena | Estado exato |
| --- | --- |
| `north-outage` | `standard`, tick 13, leitura do Norte, quatro relatos coletivos e o quinto relato local. |
| `crew-dispatch` | Missão A em deslocamento, orçamento R$ 1.200, prazo e previsão de chegada visíveis. |
| `overlapping-faults` | `chaos`, tick 43, alertas de trânsito e de energia, contador de 600 assinantes distintos. |
| `impact-review` | Tick 96, gráfico por área, impacto acumulado, custos, SLA e resultado. |
