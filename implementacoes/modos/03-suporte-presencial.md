# M03 · Suporte Presencial

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada (local, 21/12/2026 · [relatório M03](../../audits/reports/implementacoes/M03/README.md))** · **ID** `M03` · **mode_id** `field_support`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Objetivo da entrega

Implementar após a [Central de Suporte](01-central-de-suporte.md) e a base de [equipe e animações](../base/03-equipe-e-animacoes.md). O jogador despacha técnicos, seleciona peças e acompanha o atendimento no escritório. A decisão central é investigar remotamente por alguns minutos ou sair de imediato com o material disponível. Cada viagem deve ser legível em cena, inclusive no retorno à base.

O escritório e a sala dos servidores continuam prontos para jogar. Usar os pontos de passagem existentes. Não incluir construção, reposicionamento de móveis, expansão de sala ou compra de racks.

## Turno e dificuldade

Usar um turno de 96 ticks das 08h às 16h e os chamados de M01. Disponibilizar um técnico N1 e um N2. Cada um transporta uma unidade por viagem. O estoque é coletivo, com capacidade inicial indicada **por tipo de peça**. Aplicar os seguintes valores iniciais para balanceamento.

| Dificuldade | Chamados | Estoque por tipo | Prazo da reposição | Fechados mínimos | SLA mínimo |
| --- | ---: | ---: | ---: | ---: | ---: |
| `intern` | 8 | 3 | 3 ticks | 6 | 70% |
| `standard` | 12 | 2 | 4 ticks | 10 | 80% |
| `chaos` | 16 | 1 | 6 ticks | 13 | 85% |

Emitir dois chamados no início. Distribuir os demais em `floor(72 × i / (N − 2))` para `i` de 1 a `N − 2` e `N` igual ao total da linha. Começar com a recepção e uma estação da equipe. Para os restantes, sortear blocos embaralhados dos quatro casos abaixo com o gerador da partida. Se um ponto tiver visita em curso, manter o novo chamado na fila e sinalizar a hora prevista de liberação. Conservar todas as chegadas, mesmo com a equipe ocupada.

| Caso | Destino visual | Prioridade e nível mínimo | Material | Ida · reparo |
| --- | --- | --- | --- | --- |
| Impressão interrompida na recepção | `reception-front` | P3 · N1 | Cartucho | 2 · 2 ticks |
| Monitor sem sinal em uma estação | `seatFrontNodeId(serviceId)` | P3 · N1 | Cabo de vídeo | 1 · 2 ticks |
| Leitor do balcão intermitente | `reception-front` | P3 · N1 | Leitor reserva | 2 · 3 ticks |
| Conexão instável em um rack | `rackStandNodeId(serviceId)` | P2 · N2 | Cabo de rede | 3 · 3 ticks |

A base lógica fica em `hall-bay`. A volta dura o mesmo que a ida. Somar um tick para a inspeção, um para o teste e um para a confirmação do solicitante. A confirmação ocorre enquanto o técnico retorna. No exemplo do rack, sair no tick 0 permite confirmar no 9 e voltar à base no 11. O prazo do chamado termina na confirmação.

## Atendimento e estoque

Usar os comandos compartilhados de triagem, contato e alocação. Todas as ações adicionais seguem o envelope de `POST /api/support/commands`. A revisão e a posse da partida são verificadas no servidor. Nenhum comando recebe coordenadas ou duração calculadas pelo navegador.

1. **Investigar.** Em `intern`, destacar o material recomendado. Nos outros níveis, `ask_user` revela em um tick a pista que identifica a peça. Sem essa pergunta, permitir escolher entre itens compatíveis com o local. Informar a previsão do retorno e o risco de atraso.
2. **Despachar.** `dispatch_visit {ticket_id, agent_id, part_id}` exige chamado atribuído ao técnico, habilitação, presença na base, rota conhecida, material disponível e destino livre. Reservar peça, pessoa e destino em uma única transação. Iniciar o trabalho e registrar o instante previsto de chegada. Um segundo despacho ao mesmo ponto deve explicar a indisponibilidade.
3. **Inspecionar.** Na chegada, executar a inspeção automática e exibir a conclusão. Material adequado inicia o reparo. Se inadequado, o técnico retorna com a peça, o chamado volta à triagem com a pista registrada e o prazo continua correndo. Exigir nova viagem para corrigir a falha. Uma visita mal preparada sem resolução não gera reabertura.
4. **Concluir.** Ao fim do reparo, consumir uma unidade reservada e testar. Após o teste bem-sucedido, registrar `resolved`, agendar a confirmação interna de M01, liberar o destino e iniciar o retorno. O agente só pode receber outro despacho na base. Indicar o retorno na escala mesmo que o chamado já esteja fechado.
5. **Cancelar.** `recall_visit {visit_id}` é aceito apenas na ida. O retorno dura o número de ticks percorridos, com devolução imediata se a saída foi no mesmo tick. Liberar o destino ao cancelar, devolver a peça ao chegar e preservar o histórico. Não aceitar cancelamento quando o reparo já começou.
6. **Repor.** `order_part {part_id}` encomenda uma unidade consumida, sem custo monetário nesta modalidade. Permitir uma encomenda pendente por tipo. Recusar se unidades livres, reservadas e a caminho já totalizarem a capacidade. A entrega entra no estoque uma vez, inclusive após carregar uma partida.

No tick 96, aplicar primeiro os testes e confirmações previstos para o limite. Vitória exige a quantidade e o SLA da tabela, ambos inclusivos, e todos os P2 fechados. SLA sem amostra não satisfaz o mínimo. Um técnico retornando após um atendimento confirmado não bloqueia o resultado. Listar deslocamentos, peças consumidas, segundos atendimentos e causa de cada atraso.

## Estado e integração

- Manter em `mode_state` os destinos, visitas com fase e limites em ticks, estoque, reservas e entregas. Persistir todos os vínculos por ID. Publicar em `support` as previsões, opções válidas e pistas reveladas. O servidor em `backend/app/engine/simulator.py` avança as fases enquanto a sessão estiver rodando, mesmo sem renderização. Ao ocultar a aba, aplicar a política de pausa de B01. Reusar `backend/app/api/v1/saves.py` para restaurar uma viagem sem novo débito.
- Em `frontend/src/components/office/waypointGraph.ts`, resolver as rotas pelos corredores e pelo acesso à sala. Confirmar os destinos com `officeGeometry.ts` e os cinco serviços reais. Validar conectividade de todos os pares na suíte de testes. Um destino inválido deve impedir o despacho sem perda de recurso. Se faltar somente a animação, manter o progresso na ficha e registrar o erro visual.
- Integrar `RosterDirector.tsx`, `RosterWalkers.tsx` e `behaviour/reservations.ts` da mesma pasta. O técnico levanta, pega a maleta, ajusta o passo nas curvas, abaixa diante do equipamento, testa e retorna. O solicitante sinaliza com a mão e retoma a tarefa. Dar precedência ao atendimento sobre passeios ociosos. Evitar dois avatares da mesma pessoa, atravessar cadeiras ou ocupar o lugar do solicitante.
- Interpolar a posição entre os instantes do servidor, com aceleração e desaceleração breves. Pausa congela o deslocamento. Reentrada e mudança para 5× preservam o trecho atual. Movimento reduzido mantém ícone, nome, destino, fase e tempo restante. Permitir despacho e cancelamento pela lista, sem depender de um clique preciso no cenário.

## Aceite automatizado

Usar a semente `303` e o relógio de teste. Incluir limites em `backend/tests/test_field_support.py`, testar o grafo em `frontend/src/components/office/waypointGraph.test.ts` e reproduzir a visita em `frontend/e2e/field-support.spec.ts`.

| Dado | Quando | Então |
| --- | --- | --- |
| Um cabo livre e dois despachos concorrentes | Processar ambos | Um é aceito, o outro preserva pessoa e estoque, nenhuma quantidade fica negativa |
| Ida de três ticks | Cancelar após um tick | A peça volta após mais um tick e o chamado continua aberto |
| Recepção com material inadequado | Terminar a inspeção | Há retorno sem consumo, pista disponível e prazo preservado |
| Rack com peça correta e saída em 0 | Avançar até 9 e depois 11 | Chamado confirmado em 9 e técnico disponível em 11 |
| Reposição já solicitada | Salvar, retomar e repetir a entrega | Uma única unidade entra e a capacidade é respeitada |
| Agente atravessando a porta do servidor | Pausar, retomar em 5× e ativar movimento reduzido | Mesma fase e destino no painel, sem duplicação ou mudança no resultado |
| Metas alcançadas com P2 confirmado em 96 | Técnico ainda no retorno | Vitória, sem penalidade pelo retorno |

## Auditoria e capturas de entrega

Executar o [protocolo de validação](../qualidade/validacao.md). Criar `audits/reports/implementacoes/M03/README.md` com tempos esperados e observados, balanço de peças e resultados por rota e dificuldade. Gravar a viagem completa, uma devolução e uma retomada em `audits/reports/implementacoes/M03/evidencias/`.

Registrar os pares `<cena>.png` em inglês e `<cena>-pt.png` em português em `docs/screenshots/modos/field_support/`. Validar também espanhol.

- `dispatch` — material, técnico e tempo previsto.
- `route` — caminhada pelo corredor com destino visível.
- `repair` — intervenção diante do rack, sem sobreposição com a porta.
- `return` — solicitante atendido e técnico a caminho da base.

Conferir a documentação do escritório e os índices de evidências ao publicar as imagens reais.
