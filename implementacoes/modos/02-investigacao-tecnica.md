# M02 · Investigação Técnica

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada (local, 21/12/2026 · [relatório M02](../../audits/reports/implementacoes/M02/README.md))** · **ID** `M02` · **mode_id** `technical_investigation`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Objetivo da entrega

Implementar após a [Central de Suporte](01-central-de-suporte.md) e a base de [correlação e eventos](../base/04-correlacao-e-eventos.md). Colocar o jogador na função de analista que atende a uma sequência de reclamações parecidas. Ele precisa distinguir falhas locais de uma interrupção compartilhada, sustentar uma hipótese com evidências e verificar o retorno de cada pessoa atendida. O jogo deve ser solucionável sem conhecer termos técnicos em inglês.

## Preparação e dificuldade

Usar o turno de 96 ticks das 08h às 16h, a fila e os prazos de M01. Disponibilizar um N1 para casos individuais, um N2 para investigação e um N3 para intervenção. Os números abaixo são parâmetros iniciais para testes de balanceamento.

| Dificuldade | Inícios de onda em ticks | Linhas de contexto por consulta de log | Fechados mínimos | SLA mínimo |
| --- | --- | ---: | ---: | ---: |
| `intern` | 0, 42 | 2 | 8 de 10 | 70% |
| `standard` | 0, 30, 60 | 5 | 13 de 15 | 80% |
| `chaos` | 0, 20, 40, 60 | 9 | 18 de 20 | 85% |

A cada onda, emitir cinco chamados simultâneos, em ordem embaralhada pela semente. Quatro P2 descrevem o mesmo problema setorial. Um P3 descreve sintoma parecido em uma única estação com perfil desatualizado, solucionável em quatro ticks por N2 usando `erp_profile` de M01. Identificar a diferença comparando alcance e reprodução em outra estação. Em `intern`, destacar as fontes a comparar sem revelar a resposta.

Sortear os três cenários sem reposição antes de reutilizar algum. Cada investigação tem um ID próprio, inclusive se o mesmo serviço apresentar nova falha. Usar a primeira linha como caso inicial da semente de referência `202`.

| Cenário fictício | Pista do usuário | Evidência técnica discriminante | Hipótese e procedimento esperado |
| --- | --- | --- | --- |
| Vários operadores perdem a sessão | O erro acompanha a conta em outro computador | Falhas em `srv-auth` logo após uma alteração de configuração | Configuração incompatível, restaurar configuração anterior |
| Confirmação de pagamentos demora | O catálogo permanece disponível | Fila em `srv-payment` cresce com o tráfego e a versão permanece estável | Capacidade insuficiente, ampliar réplicas |
| Consultas travam ao pesquisar | Acesso direto aos demais serviços funciona | `srv-api-gw` registra esperas concentradas em `srv-search` | Dependência de busca lenta, isolar busca temporariamente e validar recuperação |

## Regras de investigação

1. Usar os comandos de atendimento de M01 para responder, atribuir e iniciar o chamado de referência. `ask_user` devolve a pista em um tick. Permitir a investigação simultânea de relatos distintos com técnicos disponíveis. Não enviar causa, correção esperada ou associação verdadeira no estado público.
2. `collect_evidence {ticket_id, source_id}` reserva N2 ou N3 por um tick. Fontes disponíveis incluem histórico de mudanças, métricas e logs sintéticos. A observação recebe ID, origem, horário e serviço. O servidor congela o resultado por fonte e onda. Consultas repetidas recuperam o mesmo resultado sem custo extra. Linhas de contexto não podem contradizer a solução.
3. `link_incident {ticket_id, incident_id}` vincula uma vez o relato a uma investigação aberta da partida. `unlink_incident {ticket_id}` desfaz o vínculo antes da intervenção. Preservar responsáveis, respostas e prazos individuais. Permitir um agrupamento plausível equivocado sem entregar a resposta por meio da validação.
4. `submit_hypothesis {incident_id, cause_id, evidence_ids}` exige uma pista do solicitante e um registro técnico de fonte independente referente à mesma onda. Rejeitar IDs inválidos ou duplicados sem custo. Uma hipótese válida, mas incompatível com as pistas, ocupa o investigador por dois ticks e devolve a contradição específica. Uma hipótese consistente libera o procedimento.
5. `apply_runbook {incident_id, agent_id, runbook_id}` exige N3 livre, hipótese sustentada e pelo menos um relato vinculado. Reservar N3 por três ticks e impedir intervenções simultâneas na mesma investigação. Se o procedimento escolhido falhar, explicar o sinal que permaneceu anormal e liberar nova tentativa. No sucesso, registrar a recuperação do serviço uma única vez.
6. Nos chamados agrupados, preparar confirmações individuais após a intervenção bem-sucedida. A confirmação interna ocorre um tick depois. O caso local indevidamente incluído recusa a solução, volta a `triaged` e perde o vínculo ativo. Um relato coletivo deixado de fora ainda requer contato e verificação. Permitir vinculá-lo à recuperação já registrada para realizar o reteste em um tick, sem reaplicar o procedimento. Manter as métricas de serviço separadas do SLA por chamado.

No tick 96, vencer se todas as causas compartilhadas tiverem recuperação validada, todos os casos locais estiverem fechados e as duas metas da tabela tiverem sido atingidas. Limites inclusivos. A ausência de amostra de SLA reprova a meta. No resultado, mostrar cronologia por onda, sinais que distinguem as hipóteses e tempo perdido em ações incorretas.

## Estado e integração

- Persistir em `mode_state` o roteiro privado, cursor de ondas, evidências descobertas, hipóteses, vínculos, tarefas e intervenções concluídas. Publicar em `support` somente opções e descobertas do jogador, com a revisão comum. Enviar as ações pelo envelope de `POST /api/support/commands`. Validar partida, autoria, estado, revisão e disponibilidade antes de consumir tempo.
- Em `backend/app/engine/log_generator.py` há geração de logs sintéticos. Reutilizar o vocabulário e o gerador da partida em `backend/app/core/runtime.py`. Vincular os sinais à causa da onda e separar a apresentação das pistas do gabarito. Conferir procedimentos em `backend/app/engine/formulas.py`. Evitar uma segunda aplicação de impacto pelo fluxo clássico de `backend/app/api/v1/incidents.py`.
- Aproveitar `frontend/src/components/modals/LogTriageTerminal.tsx` para marcar evidências, `frontend/src/components/map/ServiceMapView.tsx` para apontar a dependência e `frontend/src/components/modals/CausalChainView.tsx` para o resumo final. Permitir comparação por teclado com textos localizados em português, inglês e espanhol.
- Na sala existente, o analista vira para o monitor auxiliar, acompanha o log e aponta o serviço ao colega. O rack afetado muda de indicador junto do diagnóstico confirmado. A recuperação alinha o indicador com o estado real. Manter o desenho da sala e os equipamentos fixos. Usar ícone e texto em movimento reduzido.

## Aceite automatizado

Usar a semente `202` e relógio controlado. Isolar os casos de limite com cenários de teste do backend.

| Dado | Quando | Então |
| --- | --- | --- |
| Quatro relatos de sessão e um perfil local | Comparar o resultado em outra estação | Somente o caso local deixa de reproduzir o erro |
| Uma linha selecionada duas vezes | Enviar a hipótese | Rejeitar sem gastar ticks nem marcar a causa como conhecida |
| Cinco relatos vinculados ao serviço | Concluir a correção correta e avançar um tick | Há quatro confirmações, uma reabertura e uma única recuperação de serviço |
| Relato coletivo omitido | Vincular após a recuperação e validar | Um novo fechamento individual sem nova intervenção |
| Investigação salva durante a coleta | Retomar em 5× e consultar a fonte novamente | Mesmos IDs e ordem das pistas da execução em 1×, sem custo duplicado |
| Todas as metas de volume atingidas | Deixar um caso local pendente até 96 | Derrota explicada no resumo |

Estender a cobertura de `backend/tests/test_log_generator.py`, criar os cenários em `backend/tests/test_technical_investigation.py` e testar em `frontend/e2e/technical-investigation.spec.ts` a sequência de seleção, correlação, intervenção e recusa. Verificar que uma conta diferente não consegue consultar as pistas da partida.

## Auditoria e capturas de entrega

Seguir o [protocolo de validação](../qualidade/validacao.md). Produzir `audits/reports/implementacoes/M02/README.md` com sementes, combinação de pistas por caso, duração por dificuldade e comprovação da ausência de respostas ocultas no cliente. Gravar a investigação e a reabertura em `audits/reports/implementacoes/M02/evidencias/`.

Em `docs/screenshots/modos/technical_investigation/`, registrar `<cena>.png` em inglês e `<cena>-pt.png` em português. Validar também espanhol.

- `correlation` — cinco relatos comparados com o alcance visível.
- `evidence` — registro e resposta do usuário selecionados.
- `verification` — efeito no serviço e recusa individual.
- `diagnosis` — explicação da causa e sequência de recuperação.

Atualizar índices e documentação com links para os artefatos verificados.
