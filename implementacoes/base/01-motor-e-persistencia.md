# B01 · Motor, API e persistência

[Índice](../README.md) · [Roteiro](../roteiro.md) · [Validação](../qualidade/validacao.md)

**Estado** · Validada localmente em 21/12/2026 ([relatório B01](../../audits/reports/implementacoes/B01/README.md)). Implementada junto com [M01](../modos/01-central-de-suporte.md) em `backend/app/engine/support/` e `backend/app/api/v1/support.py`. Ajuste registrado: `revision` sobe a cada decisão aceita e na restauração, não a cada tick (ver relatório). Conferir a revisão de [arquitetura](../../ARCHITECTURE.md) em uso antes de editar.

## Separação entre os motores

O `SimulationEngine` de `backend/app/engine/simulator.py` já coordena o relógio, serviços, estado da sessão e persistência. Conservar um único laço por sessão. Despachar o avanço de cada tick para o motor clássico ou para suporte, antes de calcular tráfego, finanças e encerramento. O clássico continua com uma hora virtual por tick. Reservar `SCENARIO_REGISTRY` e `ScenarioEngine` aos cenários clássicos. Nunca lançar um chamado como se fosse uma missão clássica de duração arbitrária.

| Local | Trabalho proposto |
| --- | --- |
| `backend/app/engine/support/` | Tipos, catálogo explícito, transições, relógio, indicadores e serialização |
| `backend/app/engine/support/modes/<mode_id>.py` | Implementar inicialização, ações específicas, avanço e avaliação do resultado por modo base, sem rede ou SQL na regra |
| `backend/app/engine/simulator.py` | Integrar reset, pausa, `_run_loop`, `get_state_payload`, captura e restauração de snapshot, inclusive rollback |
| `backend/app/api/v1/support.py` e `backend/app/api/router.py` | Adicionar rotas tipadas e registrá-las, sem importar arquivos a partir de texto enviado pelo cliente |
| `backend/app/api/v1/sessions.py`, `saves.py` e `ws.py` | Compatibilizar as rotas existentes e a telemetria |
| `services/api.ts`, `hooks/useSimulationSocket.ts` e `store/useGameStore.ts` sob `frontend/src/` | Consumir o contrato uma vez e derivar seletores por painel |
| `frontend/src/components/support/` | Componentes novos, com entradas e resultados tipados, localização e testes |

As carteiras em reais dos modos econômicos usam inteiros em centavos e lançamentos identificados por operação. Não chamar também `_apply_financial_event` do clássico para o mesmo efeito. Bloquear mutações exclusivas do clássico durante suporte, inclusive atalhos e rotas diretas. Preservar leitura, pausa, velocidade e saves pertinentes. Voltar ao menu não encerra a partida implicitamente.

## Contrato HTTP proposto

Usar os mesmos prefixos, cliente HTTP, política de origem, autenticação e resposta de erro do aplicativo existente. Manter IDs estáveis, códigos de erro localizáveis, campos extras proibidos, enums fechados e limites de tamanho. Datas de calendário usam UTC. Tempo de partida usa inteiros.

- `GET /api/modes` devolve os modos disponíveis, versão de regras, dificuldades, duração, objetivos e capacidades. Usar apenas conteúdo já implementado. M11 e M12 indicam o jogo base elegível. M13 mantém as rotas antigas.
- `POST /api/modes/start` recebe um `request_id` único, `mode_id` do jogo base, `difficulty`, `player_id` no escopo atual, `variant` (padrão `standalone`, depois `career` ou `daily_challenge`) e, no treino, `seed` opcional. Vincular `mission_id` apenas à carreira e `challenge_id` apenas ao desafio diário. Para substituir sessão ativa, exigir confirmação na UI e o identificador da sessão observada no pedido. Retornar a mesma partida para uma repetição idêntica. Em carreira e desafio o servidor escolhe as condições pela missão selecionada. Começar em pausa.
- `GET /api/session/state` e `/ws/telemetry` preservam o contrato atual. Incluir `support` nulo ou ausente no clássico. Em suporte expor `run_id`, `mode_id`, `variant`, `rules_version`, `revision`, `tick`, `shift_index`, `shift_tick`, `phase`, fila, agentes, ações permitidas, métricas, objetivos, eventos descobertos, parte pública de `mode_state` e resultado. Nunca enviar as respostas corretas, a fila futura completa ou dados de outra conta.
- `POST /api/support/commands` é a entrada única das decisões. Validar a combinação ação/carga pelo jogo e fase. Devolver `command_id`, `run_id`, revisão aceita e os eventos públicos da ação. Publicar a projeção atual também durante pausa usando o fluxo de `backend/app/core/state_push.py`. A tela pode mostrar “enviando” até o reconhecimento.
- Reutilizar `POST /api/session/start`, `pause` e `speed` no mesmo prefixo. Encerramento voluntário requer confirmação e gera resultado de abandono, salvo retirada válida prevista em M10. Reset clássico limpa `support`. Troca de modalidade nunca mistura duas simulações.

Exemplo de início em treino, usando o identificador de uma empresa de teste local.

```json
{"request_id":"58ced66b-03d9-4d4c-9c64-02500827a395","mode_id":"help_desk","difficulty":"standard","player_id":"qa-local","variant":"standalone","seed":101}
```

Exemplo de comando após receber a revisão 3. Usar na aplicação os IDs reais do estado.

```json
{
  "command_id": "51979c60-cc93-4728-b297-43c80c7452d5",
  "run_id": "21293601-b28a-4a7a-81b7-c3c9bbf21a2a",
  "expected_revision": 3,
  "action": "triage_ticket",
  "payload": {"ticket_id":"T-001","category_id":"printing","priority":"P4"}
}
```

Dentro da seção crítica da sessão, verificar o proprietário e a partida antes de consultar o registro de comandos. Para o mesmo ID e conteúdo aceito, devolver o recibo original mesmo se a revisão atual tiver avançado. Reutilizar o ID com conteúdo diferente ou uma revisão obsoleta gera 409. Pedido malformado gera 422. Recursos alheios não devem revelar a existência de outra partida. O modo hospedado mantém as respostas de sessão expirada da camada de acesso. Erro de domínio não avança revisão, energia, caixa nem gerador aleatório. Em conflito, sincronizar o estado e pedir nova decisão. Não reenviar ações antigas automaticamente.

## Relógio e ordem das operações

1. Em suporte, `tick=0` apresenta a primeira cena. Um tick equivale a 5 minutos de jogo e 6 segundos reais em 1×. As opções 2× e 5× reduzem a espera para 3 e 1,2 segundo. Um turno completo tem 96 ticks, 8 horas virtuais e 9min36s reais em 1×. M09 encerra até 48. Não somar tempo de carregamento.
2. Permitir leitura e preparação de ordens durante pausa. Só o avanço do servidor consome tempo, conclui ações temporizadas, responde perguntas e produz chegadas. Usar o fluxo de pausa atual e `frontend/src/utils/simPause.ts`. Não retomar por fechar um modal quando já havia pausa manual. Ocultar a aba solicita pausa da sessão ativa. Se houver desconexão, a UI bloqueia comandos e consulta o estado ao voltar. Nunca inferir que a pausa foi recebida.
3. Serializar comandos e ticks. A cada avanço, contabilizar o intervalo anterior, aplicar conclusões e confirmações vencidas em ordem estável de tick e ID, emitir eventos e chegadas previstos, recalcular prazos e metas, depois avaliar encerramento. Ação de duração 3 iniciada em 8 termina em 11. Em 96 aplicar as confirmações de 96 antes do resultado.
4. Em múltiplos turnos, usar `tick` acumulado e `shift_index` a partir de 1. Exibir `shift_tick` de 0 a 96. Fechar o turno antes de preparar o seguinte em pausa, sem repetir o último intervalo. Prazos absolutos atravessam a virada, salvo regra explícita do modo. Fora do expediente não há avanço implícito.
5. Toda mutação aceita incrementa `revision` uma vez e é persistida com seu recibo. Seguir o mecanismo transacional de `_atomic_action` e o controle das gravações assíncronas do simulador. Publicar somente estado confirmado. No cliente, descartar quadros anteriores e buscar estado integral em lacunas, retomada ou mudança de partida.

## Persistência, contas e migração

- `GameSession` em `backend/app/models/session.py` já contém `runtime_json`. Propor um bloco opcional `runtime_json.support` com `version=1`, identificação, configuração, estado do gerador da sessão, agenda de eventos, histórico necessário, fila, agentes, prazos, indicadores, recibos e `mode_state` privado. Ausência do bloco significa clássico. Separar a versão deste bloco da versão global do save.
- Estender a captura usada por `_persist_snapshot` e a validação em `_try_restore_from_snapshot`. Em `backend/app/api/v1/saves.py`, `_decode` confere formato e colunas. Validar o bloco inteiro antes de substituir o estado. Restaurar em pausa com revisão superior à que a tela anterior viu. Invalidar comandos da linha de tempo descartada. Preservar o identificador original de liquidação da partida. Manter três slots e indicar modo, dificuldade, turno e objetivo.
- Versão desconhecida, referência quebrada ou snapshot corrompido deve manter o arquivo recuperável e a partida atual intacta. Criar migração explícita e testes com fixtures antigas antes de mudar colunas ou elevar versão. Não apagar silenciosamente o save. Testar falha durante gravação e restauração.
- Progressão permanente e tentativas diárias ficam fora do conteúdo restaurável dos slots, com migração Alembic, chave de proprietário e restrição de unicidade por tentativa. Gravar o resultado e seus créditos atomicamente. Em M10 compactar eventos concluídos em totais verificáveis. Preservar IDs pendentes e recibos duráveis para que um replay tardio não refaça uma cobrança.
- No local há uma sessão compartilhada. O identificador da empresa selecionada separa registros de jogo, sem autenticar usuários. Manter o serviço local restrito ao próprio computador. No hospedado usar o escopo resolvido por `backend/app/hosted.py` e `backend/app/core/runtime.py`, inclusive banco, auditoria e gerador aleatório por conta. Preservar cookie, verificação de origem e base `/play/{binding}` de HTTP e WS. Não confiar em `player_id` como autorização.
- A mesma semente, versão, dificuldade e sequência de comandos nos mesmos ticks devem reproduzir o mesmo resultado desconsiderando IDs externos e horários reais. Guardar a sequência das decisões importantes no relatório da partida, sem segredos nem dados pessoais.

## Aceite da base

Provar com testes de integração uma partida M01 mínima do início ao resultado, restauração no meio de uma pergunta, atualização de duas abas em pausa e rejeição de ordem atrasada. Injetar falha de persistência e verificar rollback da fila, RNG e saldo. Comparar execução contínua e retomada, inclusive após reiniciar o servidor. Alternar clássico → suporte → slot clássico e verificar relógio, dinheiro, metas e cinco racks. Em duas contas hospedadas, repetir o mesmo `player_id` e provar independência de estados, slots e WebSockets. Registrar o que foi efetivamente validado no relatório B01.
