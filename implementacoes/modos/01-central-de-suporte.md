# M01 · Central de Suporte

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada** (local, 21/12/2026 · [relatório M01](../../audits/reports/implementacoes/M01/README.md)) · **ID** `M01` · **mode_id** `help_desk`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Objetivo da entrega

Em um turno das 08h às 16h, coordenar a central de atendimento. A cada chamado, descobrir quem está impedido de trabalhar, escolher a prioridade, responder, distribuir o trabalho e acompanhar a confirmação do solicitante. Um caixa parado em horário de pico pode ter mais impacto do que dez pedidos individuais de acesso.

Implementar após o núcleo compartilhado de suporte, conforme o roteiro. Ler os contratos de [motor e persistência](../base/01-motor-e-persistencia.md), [chamados e indicadores](../base/02-chamados-e-indicadores.md) e [equipe e animações](../base/03-equipe-e-animacoes.md). Este é o primeiro modo jogável da expansão. Entregar uma partida completa antes de incorporar investigação avançada, deslocamentos ou contratos. Todos os relatos e respostas vêm de casos sintéticos localizados em português, inglês e espanhol.

## Turno e dificuldade

Iniciar por `POST /api/modes/start` usando `help_desk`. A partida começa pausada em `tick=0` com dois chamados disponíveis. Exibir o objetivo e os prazos antes da primeira decisão. Começar a contagem somente ao iniciar o turno. Cada tick equivale a cinco minutos virtuais. O turno dura 96 ticks, ou 9min36s em 1× sem pausas. Manter o relógio do jogo clássico inalterado.

Parâmetros sugeridos para o primeiro balanceamento. A quantidade de chamados inclui os dois iniciais. Os prazos por prioridade seguem o contrato comum.

| Dificuldade | Chamados | Pessoas disponíveis | Fechados mínimos | SLA mínimo | CSAT mínimo |
| --- | ---: | --- | ---: | ---: | ---: |
| `intern` | 10 | 2 N1, 1 N2, 1 N3 | 7 | 70% | 65 |
| `standard` | 14 | 2 N1, 1 N2, 1 N3 | 11 | 80% | 75 |
| `chaos` | 18 | 1 N1, 1 N2, 1 N3 | 15 | 85% | 80 |

- Emitir os dois iniciais em `0`. Para `N` chamados, emitir os demais em `floor(72 × i / (N − 2))`, com `i` de 1 a `N − 2`. Isso deixa duas horas virtuais para concluir o último atendimento.
- Reservar os dois primeiros modelos da tabela abaixo e uma indisponibilidade coletiva na metade da janela de chegadas, no tick 36. Sortear os demais com o gerador da partida, excluindo P1. Em `chaos`, substituir o penúltimo chamado por um P1 adicional. Um único incidente coletivo não deve criar uma onda infinita de chamados.
- No nível inicial, indicar uma pergunta útil e explicar a prioridade uma vez por categoria. No padrão, exibir impacto e fila. No caos, exigir uma pergunta para revelar o alcance de um caso inicialmente ambíguo. Não ocultar o prazo vigente.
- O motor avalia o resultado no tick 96 depois de processar respostas agendadas para o limite. Vitória exige todos os mínimos da linha e nenhum P1 diferente de `closed`. Igualdade conta como sucesso. Sem amostra de SLA ou CSAT, o mínimo correspondente não foi alcançado. Exibir cada meta não alcançada. Não encerrar a partida por uma única violação intermediária.

## Casos de referência

Os nomes da causa, da resposta útil e da solução esperada ficam no servidor. Os tempos são de trabalho efetivo para o nível mínimo habilitado. A confirmação do usuário é uma etapa separada. Os IDs dos casos podem ser reutilizados em outras modalidades.

| Modelo | Relato inicial | Pista a obter | Impacto esperado | Nível mínimo · ticks | Resolução adequada |
| --- | --- | --- | --- | --- | --- |
| `print_queue` | A impressora parou | Há outra impressora disponível | P4 | N1 · 2 | Redirecionar a fila |
| `sales_terminal` | Não consigo vender | A única estação de venda está bloqueada | P2 | N1 · 3 | Recuperar a sessão do terminal |
| `account_access` | Esqueci minha senha | Identidade validada pelo fluxo fictício | P4 | N1 · 2 | Oferecer recuperação de acesso simulada |
| `slow_device` | Meu computador travou | Lentidão em um único dispositivo | P3 | N1 · 3 | Encerrar a tarefa local bloqueada |
| `erp_profile` | Não consigo usar o ERP | Permissão aprovada e ainda não aplicada | P3 | N2 · 4 | Sincronizar o perfil aprovado |
| `finance_network` | O financeiro perdeu conexão | Apenas o setor está isolado | P2 | N2 · 4 | Ativar contingência do setor |
| `sales_outage` | Todas as lojas pararam | Falha de pagamentos compartilhada | P1 | N3 · 3 | Aplicar o procedimento de continuidade de vendas |
| `company_network` | A empresa ficou sem rede | Todas as áreas sem rota | P1 | N3 · 3 | Acionar o enlace de reserva da simulação |

Se o jogador escolher o modelo de solução errado, devolver uma explicação baseada na pista. Nunca pedir credenciais reais, executar comandos externos ou depender de IA para validar um caso. Em M01, o evento coletivo tem procedimento guiado. A identificação de causa entre relatos independentes é ampliada no [M02](02-investigacao-tecnica.md).

## Regras de decisão e contrato

Enviar ações por `POST /api/support/commands` no envelope comum `{command_id, run_id, expected_revision, action, payload}`. O servidor valida a conta, a partida, a revisão, o chamado e a habilitação do técnico. Repetição do mesmo comando já aceito não consome novo tempo nem gera crédito adicional.

1. **Triagem.** `triage_ticket` recebe `ticket_id`, `category_id` e `priority`. Apresentar alcance, urgência e alternativa disponível. Uma classificação incorreta afeta a ordem de trabalho e pode ser corrigida. Calcular prazos a partir do impacto efetivo e da abertura original, sem permitir que rebaixar a prioridade reinicie o SLA.
2. **Contato.** `publish_update` usa `ticket_id` e `template_id` para reconhecer a demanda e explicar o próximo passo. `ask_user` usa `ticket_id` e `question_id`. A primeira comunicação válida registra a primeira resposta uma única vez. O usuário simulado responde após um tick. Agendar somente uma pergunta pendente por chamado e exibir a resposta no histórico. Se liberado durante a espera, o agente precisa estar disponível novamente antes de retomar.
3. **Alocação.** `assign_ticket` liga `ticket_id` e `agent_id` disponíveis. `start_work` recebe `ticket_id` e inicia a análise. Aceitar um único trabalho ativo por pessoa. O nível N1 pode investigar e escalar para N2, N2 para N3. O jogador também pode atribuir diretamente a um especialista livre. `escalate_ticket` recebe `ticket_id`, `target_tier` e `reason_id`, libera o responsável anterior e mantém pistas, prazo e contato inicial.
4. **Atendimento.** `apply_solution` recebe `ticket_id` e `solution_id` e inicia a tarefa pelo tempo da tabela. Validar os requisitos da opção escolhida. Uma tentativa legítima inadequada consome o tempo de execução. Rejeitar opções inexistentes ou incompatíveis com a função sem alterar recursos. O relógio só avança com a partida rodando.
5. **Retorno.** Ao terminar o trabalho, registrar `resolved` e agendar `confirm_resolution` interno em um tick. Confirmação positiva fecha. Recusa retorna para `triaged`, mantém o histórico, libera o técnico e incrementa a reabertura uma única vez. Não aceitar confirmação enviada pelo navegador. Uma resposta repetida ou o agrupamento de relatos não equivale a fechamento.

Em `mode_state` manter o plano de chegada, cursor, metas, instruções já exibidas e tarefas com vencimento. Reutilizar chamados, comunicação, alocação, métricas e histórico comuns. Não criar uma segunda cópia da fila no cliente. Expor em `support` somente dados de atendimento já descobertos, opções visíveis, tempos, contadores e objetivos. Não expor a solução correta, futuras chegadas ou dados de outra conta.

## Experiência visual e integração

- Na barra inferior de `frontend/src/components/layout/BottomDock.tsx`, incluir a fila com filtros de prioridade, técnico e prazo. Ordenar por risco de violação, prioridade, abertura e ID estável. Selecionar um item abre o histórico e realça o responsável sem cobrir a barra superior. Mostrar números absolutos junto das porcentagens.
- Incorporar a disponibilidade dos níveis na ficha em `frontend/src/components/dock/EngineerSheet.tsx`. `backend/app/engine/staff.py` já modela competências, nível de experiência e plantão. A função N1/N2/N3 é uma qualificação adicional e não substitui esses campos.
- O operador ajusta o headset, atende, digita, escuta e chama um colega ao escalar. Mostrar uma reação discreta de alívio na confirmação. Em movimento reduzido, manter a postura de trabalho e substituir o gesto por um rótulo legível. Preservar mesas, cinco racks e refrigeração, sem controles de construção.
- Integrar a fila ao motor em `backend/app/engine/simulator.py` e ao armazenamento de partidas em `backend/app/api/v1/saves.py`. Registrar o roteador comum em `backend/app/api/router.py`. Consumir `support` via `frontend/src/hooks/useSimulationSocket.ts` e `frontend/src/store/useGameStore.ts`. O estado continua no servidor durante pausa, desconexão e retomada.

## Aceite automatizado

Usar a semente de teste `101` e relógio controlado. Para limites específicos, montar uma fila de teste no backend sem criar endpoints de depuração.

| Dado | Quando | Então |
| --- | --- | --- |
| Fila padrão recém-aberta | Iniciar o turno e avançar até 72 | Existem 14 IDs distintos, um P1 em 36 e nenhuma chegada depois de 72 |
| P1 aberto em 36 | Responder em 37 e confirmar em 42 | Ambos os prazos são cumpridos, mesmo se a interface foi pausada |
| Mesmo P1 | Rebaixar prioridade e confirmar em 43 | O atraso original permanece e conta uma vez |
| Técnico já ocupado | Atribuir outro trabalho e repetir o comando anterior | A segunda atribuição falha e o trabalho original continua intacto |
| Atendimento rejeitado pelo usuário | Restaurar um checkpoint anterior à resposta e repetir o turno | O chamado reabre uma vez na linha restaurada e não duplica recompensas permanentes |
| Onze fechamentos no padrão e metas restantes cumpridas | Chegar a 96 com um P1 ainda pendente | Derrota com indicação do P1, mesmo havendo volume suficiente |
| Escritório no modo clássico | Abrir o jogo local ou por convite | Não há fila de suporte espúria nem alteração dos prazos clássicos |

Adicionar os casos em `backend/tests/test_help_desk.py` e `frontend/e2e/help-desk.spec.ts`. Cobrir também as duas contas simultâneas e o fluxo por teclado até o resultado do turno. Referenciar testes e comandos executados no dossiê.

## Auditoria e capturas de entrega

Seguir o [protocolo de validação](../qualidade/validacao.md). Criar `audits/reports/implementacoes/M01/README.md` com a versão, semente, fórmulas efetivamente usadas, resultados por nível, divergências e evidências de salvar, restaurar e reabrir. Gerar as imagens em `docs/screenshots/modos/help_desk/` nos pares `<cena>.png` em inglês e `<cena>-pt.png` em português.

- `queue` — os dois primeiros chamados com impactos diferentes.
- `escalation` — histórico da conversa e transferência de nível.
- `reopened` — recusa do solicitante e prazo original.
- `shift-result` — metas, satisfação e reaberturas no fim do turno.

Validar também espanhol e movimento reduzido. Gravar o atendimento e a transferência em `audits/reports/implementacoes/M01/evidencias/`. Atualizar os índices e guias aplicáveis somente depois de verificar os artefatos reais.
