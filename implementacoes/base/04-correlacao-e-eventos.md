# B04 · Correlação de chamados e eventos de operação

[Índice](../README.md) · [Chamados](02-chamados-e-indicadores.md) · [M02](../modos/02-investigacao-tecnica.md) · [Validação](../qualidade/validacao.md)

**Estado** · Validada com pendências (local, 21/12/2026 · [relatório B04](../../audits/reports/implementacoes/B04/README.md)): correlação usada por M02 e baralho de imprevistos no treino da Central; a lição da Academia, `open_investigation` na fila livre e o contato em lote aguardam os modos que declararem essas capacidades. Construir o agrupamento depois da primeira central funcional. Começar com os casos fixos de M02. Habilitar eventos adicionais conforme cada modo declarar sua capacidade.

## Laboratório de causa compartilhada

Em uma lição da Academia, emitir cinco chamados entre os ticks 0 e 4. No primeiro, o ERP demora a abrir. No segundo, os pedidos não aparecem. No terceiro, o RH não consegue consultar a folha. Depois chegam relatórios vazios e um aplicativo comercial parado. Nomes distintos escondem uma dependência lógica compartilhada, o banco de dados. Em cada contato o jogador descobre origem, início e alcance. Em uma segunda tentativa, substituir a queixa do RH por uma permissão individual incorreta.

Usar pistas independentes. O monitor do gateway mostra latência de consulta e tráfego de rede normal. O histórico revela que o problema começou após importar o lote de fechamento. Perguntar se a falha ocorre em outro terminal separa o caso local. Na primeira versão da lição, interromper o lote simulado, verificar a recuperação e confirmar cinco usuários. Na segunda, quatro melhoram e um exige correção local. O resultado explica o motivo da recusa.

Representar a dependência no grafo de diagnóstico. O desenho físico continua com `srv-auth`, `srv-api-gw`, `srv-payment`, `srv-notify` e `srv-search`. Não criar um sexto rack para o banco. A lição é um exercício separado das ondas obrigatórias de M02.

## Regras implementáveis

1. Gerar uma causa privada com ID, janela, serviços afetados, sintomas, evidências e procedimento válido. Cada relato mantém seu próprio `ticket_id`. A investigação pública ganha `incident_id` independente da causa verdadeira. Em uma onda prevista, abrir uma investigação sem pré-selecionar vínculos.
2. Na fila livre, sugerir “Investigar em conjunto” ao haver pelo menos três abertos em seis ticks com serviço lógico ou sintoma compatível. Expor quais pistas motivaram a sugestão. O aceite cria a investigação via `open_investigation {ticket_id}`. Permitir investigar também duas queixas, sem impor o limiar de sugestão. Uma investigação ativa por chamado.
3. Usar os comandos de [M02](../modos/02-investigacao-tecnica.md) para coletar evidências, vincular, desfazer, formular hipótese e aplicar procedimento. Não inferir a resposta pelo idioma ou texto livre. Ação inconsistente pode produzir informação útil. Se duas fontes repetem a mesma observação, contar uma evidência.
4. Antes de intervir, mostrar área, técnico, prazo e efeito estimado. O procedimento de sucesso restaura a causa uma vez. Uma falha concomitante pode manter o serviço indisponível. Reavaliar cada dependência antes de declarar recuperação. Contar usuários afetados pela união dos IDs a cada intervalo.
5. Permitir contato em lote apenas com destinatários explícitos e modelo apropriado. Registrar a primeira resposta separadamente em cada entrega. Confirmar individualmente, reabrir falsos positivos e permitir reteste de casos esquecidos. Relato associado após recuperação não requer repetir o custo da correção.
6. No resumo, revelar a linha do tempo e comparar vínculos corretos, indevidos e ausentes. Calcular precisão = acertos ÷ vinculados e cobertura = acertos ÷ relacionados reais, com `null` para amostra vazia. Preservar o SLA e CSAT de [B02](02-chamados-e-indicadores.md).

## Baralho de imprevistos

Cada evento contém `event_id`, código, tick de aviso, tick de início, duração, entidades afetadas, alternativas, efeito único e critério de encerramento. O servidor escolhe eventos elegíveis pela semente e persiste o baralho e seu cursor. Usar `respond_event {event_id, option_id}` para decisões discretas, com prazo e opção automática expostos. Uma escolha deve deixar consequência perceptível no escritório e no relatório.

| Evento | Sinal e decisão | Regra inicial verificável |
| --- | --- | --- |
| Segunda-feira de alta demanda | Telefones tocam na abertura. Adiantar triagem ou manter fila normal. | Antecipar dois P3 previstos para os ticks 0 e 2. Preparação revela o setor de ambos. |
| Volta das férias | Grupos chegam e pedem acesso. | Trocar dois P4 previstos por recuperação de conta. Orientação coletiva permite responder aos dois com um aviso. |
| Atestado médico | Um técnico avisa que vai se ausentar. | Retirar um agente elegível por 12 ticks. Redistribuir pendências sem reiniciar prazos. Excluir se remover cobertura indispensável. |
| Queda de energia | Iluminação de emergência e aviso do setor. | Transferir a operação para reserva em 2 ticks de N2 ou aguardar 6 ticks. Exibir o período de indisponibilidade. |
| Entrada de funcionários | Recepção cheia e solicitações de acesso. | Reservar N1 por 3 ticks na integração ou tratar individualmente dois casos planejados. Confirmar ambos. |
| Atualização de ERP | Mudança agendada coincide com lentidão. | Adiar por 12 ticks ou realizar agora e investigar uma onda já reservada. Mostrar dependências. |
| Diretor com urgência | Pedido individual interrompe reunião. | Explicar prazo ou desviar um agente. Preservar prioridade efetiva e medir espera real da fila. |
| Cliente ameaça cancelar | Conta em risco pede retorno. | Em M07, oferecer o crédito previsto no contrato ou priorizar atendimento. Nunca aplicar cancelamento em duplicidade. |
| Internet indisponível | Múltiplos usuários perdem acesso. | Usar uma falha programada de M06. Aplicar o impacto sobre assinantes distintos e manter os incidentes locais separados. |
| Fechamento do mês | Consultas e relatórios entram em disputa. | Vigiar o lote com N2 por 2 ticks ou executar a investigação de banco reservada. |
| Mudança de escritório | Pessoas aguardam reconexão em outra mesa. | Converter duas visitas previstas em uma rota de M03 com destinos existentes. Nenhuma edição da planta. |
| Fim de vida do equipamento | Aviso de substituição em estação de trabalho. | Reservar uma peça para a visita ou agendar novo atendimento com a entrega prevista em M03. |

### Frequência e balanceamento

Em treino com eventos ativados, começar com 1/2/3 cartas por turno em `intern`, `standard` e `chaos`. Os horários candidatos são 0, 24 e 48. Eventos de calendário usam apenas horários compatíveis. Evitar repetição até esgotar cartas permitidas. Não somar eventos às partidas com contagens fechadas sem reservar os casos na geração inicial. Em M12 fixar previamente as cartas. Descartar antes do sorteio as que exigirem sistemas ausentes. Se faltar carta elegível, manter a fila original.

Testar o mesmo cenário nos três idiomas com decisões iguais, conferindo os mesmos IDs, prazos e resultado. Cobrir dois eventos simultâneos por fixture, falsa correlação, causa ignorada, retorno parcial, cancelamento durante intervenção e restauração após a escolha. Na lição com cinco vínculos e uma permissão local, obter 80% de precisão e 100% de cobertura da causa compartilhada. Registrar a inspeção de evidências, a reação da equipe e a confirmação individual na auditoria B04.
