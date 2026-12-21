# M05 · Gestão de TI

**IncidentZero — IT Support & Operations Simulator**

**Estado: Planejado** · **ID** `M05` · **mode_id** `it_management`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Objetivo do jogo

Assumir a coordenação da TI interna por um mês de 20 turnos úteis. O jogador decide quem atende, quem pode sair para uma visita, quando liberar alguém para treinamento e quanto reservar para a próxima emergência. A diretoria avalia prazos, satisfação, condições da equipe e caixa. A rodada começa no escritório pronto, com a sala do servidor intacta.

**Pré-requisitos técnicos** — [M01](01-central-de-suporte.md) (`help_desk`), [M02](02-investigacao-tecnica.md) (`technical_investigation`) e [M03](03-suporte-presencial.md) (`field_support`). Reutilizar seus fluxos de atendimento, investigação e deslocamento, inclusive validação da solução pelo usuário. A dependência orienta a ordem de entrega e dispensa obrigar o jogador a vencer outros modos.

## Parâmetros iniciais propostos

| Dificuldade | Verba única | Chamados por turno | SLA mínimo | CSAT mínimo | Moral mínima | Reserva final |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `intern` | R$ 27.000 | 8 | 75% | 70 | 50 | R$ 2.000 |
| `standard` | R$ 24.000 | 12 | 85% | 75 | 60 | R$ 3.000 |
| `chaos` | R$ 21.000 | 16 | 90% | 80 | 65 | R$ 3.500 |

- Abrir com dois N1 (R$ 90 cada por turno), um N2 (R$ 150) e um N3 (R$ 220). Somar R$ 150 de operação por turno. A despesa inicial é R$ 700 por turno ou R$ 14.000 em 20 turnos, mesmo com folga ou treinamento. Moral coletiva inicial 75, limitada a 0–100. Usar a energia individual e as pausas comuns.
- Distribuir os `n` chamados de base nos ticks `1 + floor(72 × i / n)` para `i` de 0 a `n - 1`. Repetir a série impressão presencial P3 de M03, conta P4, ERP P3 e rede P2 de M01. Aplicar estoque, reposição e despacho de M03 conforme a dificuldade. Eventos abaixo substituem ocorrências ou acrescentam volumes explícitos. Exibir previsão de demanda, vencimentos e custo da escala antes da abertura.
- Aplicar os prazos e métricas comuns. No tick 96, contabilizar trabalho e confirmações, debitar a despesa diária uma vez, atualizar moral, testar derrota e mostrar o balanço. Manter chamados abertos com idade acumulada em ticks de serviço. Pausar para leitura e retomada no turno seguinte. Ninguém trabalha enquanto o resumo estiver aberto.

## Decisões e efeitos

| Ação e parâmetros de `payload` | Validação e efeito no servidor |
| --- | --- |
| `hire_technician {level}` | Aceitar N1, N2 ou N3 com vaga e ao menos mais um turno de campanha. Debitar R$ 600, R$ 900 ou R$ 1.200 ao autorizar. Gerar profissional disponível no turno seguinte, com diária da função. Até 6 efetivos, incluindo admissões pendentes. |
| `train_technician {agent_id}` | N1 ou N2 efetivo livre, em serviço e sem treinamento agendado. Debitar R$ 500 e ocupar 12 ticks consecutivos dentro do turno. Ao concluir, promover um nível e habilitar suas atribuições. Cobrar a nova diária a partir do próximo turno. Uma promoção por pessoa por mês. |
| `book_relief {level}` | Reservar um substituto N1 por R$ 180 ou N2 por R$ 300, imediato até o encerramento do turno. Uma contratação temporária por turno. O substituto entra no fluxo de escalonamento e passagem de serviço, sem diária adicional. |
| `fund_prevention {category}` | Investir R$ 1.000 uma vez por mês em cada categoria elegível (`printer` ou `erp`). A partir do próximo turno, suprimir a primeira ocorrência ordinária daquela categoria a cada turno. Preservar os eventos especiais e informar volume evitado separadamente. |
| `set_dispatch_policy {policy}` | `manual` deixa a distribuição ao jogador. `deadline` atribui chamados já triados por menor prazo restante. `severity` prioriza P1 a P4. Desempatar por abertura e ID. Escolher o menor nível habilitado e livre e depois o menor ID. Validar `assign_ticket`. Para visitas, manter `assigned` até a escolha da peça e `dispatch_visit`. Nos demais atendimentos, acionar `start_work`. Preservar decisões de diagnóstico, solução e visitas. |

Recusar gasto que exceda o saldo disponível. Exibir o saldo projetado até o dia 20 com despesas já comprometidas antes da confirmação. Manter a opção de assumir risco quando a projeção futura estiver negativa. Registrar a diária com a composição da folha no início de cada turno. Encerrar a participação de temporários ao fim do turno, devolvendo pendências à fila conforme `handoff_shift`, com histórico e prazos preservados.

Ao fechar cada turno, somar 2 de moral se todo efetivo em serviço terminou com energia ≥ 40 e subtrair 4 por efetivo que terminou abaixo de 20. Subtrair 3 por P1 que venceu pela primeira vez no turno. Excluir afastados e temporários do cálculo de energia. Não premiar equipe sem participantes. Limitar o resultado após somar todos os efeitos. Mostrar a variação detalhada.

### Eventos reproduzíveis

1. Nos turnos 1, 6, 11 e 16, acrescentar três pedidos P3 de integração de funcionários no tick 2. Os três competem pelos mesmos atendentes. Usar o procedimento de conta de M01 com perfil de admissão aprovado, 2 ticks de N1 e confirmação individual. Manter a prioridade P3 deste evento.
2. No turno 6 o N2 inicial se afasta até a próxima abertura. Anunciar no balanço do turno 5 para o jogador decidir entre treinamento, substituição temporária e redistribuição.
3. No turno 12, substituir a quarta ocorrência por falha P1 de ERP após atualização. Usar a hipótese de configuração de `srv-auth` da primeira investigação de M02. Pergunta e leitura técnica podem ocorrer em paralelo no primeiro tick, seguidas da intervenção N3 de três ticks e da confirmação em um. Exigir atualização à diretoria antes da confirmação. No turno 19, substituir a primeira por uma mudança de setor P2 que exige uma visita ao posto de trabalho. Usar a rota, peça e tempos de monitor de M03 com prioridade P2 por paralisação do setor. Exibir os conflitos de escala quando um técnico já estiver em campo.

**Resultado** — Derrota imediata após fechamento com saldo negativo ou moral zero. No turno 20, vencer ao atingir todos os limites da tabela, sem P1 ou P2 aberto e com ao menos 95% de todos os chamados gerados encerrados. Amostra vazia de SLA ou CSAT não satisfaz a meta. Caso contrário, registrar derrota por metas insuficientes. Listar metas, valores brutos, folha, investimentos, volume evitado e os três maiores motivos de atraso. Oferecer nova tentativa com a mesma semente.

## Implementação orientada ao repositório

1. Extrair o serviço de escala e despesas para reúso por M07. Em `backend/app/engine/staff.py`, mapear as competências de suporte separadamente das especialidades dos serviços clássicos. Em `backend/app/engine/simulator.py`, ligar o controlador de M05 à inicialização, avanço e restauração do modo. Usar `_write_unit()` e a trilha de auditoria do motor.
2. No `mode_state` versionado, manter `shift_number`, `opening_roster`, `hires`, `training_jobs`, `absence_windows`, `relief_staff`, `morale`, `dispatch_policy`, `prevention`, `scheduled_events`, `processed_event_ids`, `balance_brl_cents`, `ledger` e `shift_reports`. Referenciar IDs comuns de técnicos e chamados. Usar centavos inteiros e chave estável por despesa, por exemplo `payroll/6`. Desativar receita e folha automáticas em US$ do modo clássico nesta sessão. Preservar saves antigos sem esses campos.
3. Registrar o modo em `POST /api/modes/start` e as ações da tabela em `POST /api/support/commands`, conforme o contrato comum. Validar conta, partida ativa, revisão, idempotência e disponibilidade dentro da mesma transação. Emitir eventos `support` para contratação, indisponibilidade, promoção, gasto e fechamento, incluindo causa, turno e saldo posterior. Restaurar reservas e eventos sem gerar nova cobrança.
4. Em `frontend/src/`, estender `types/game.ts`, `services/api.ts` e `store/useGameStore.ts`. Integrar escala e previsão à árvore `components/dock/EngineerRosterPanel.tsx`, alertas a `MetricsPanel.tsx` e balanço a `components/modals/PostMatchDebriefModal.tsx`. Oferecer atalhos para o chamado afetado e os detalhes de cada custo. Traduzir textos e rótulos de acessibilidade em inglês, português brasileiro e espanhol.
5. Em `components/office/RosterDirector.tsx`, usar trajetos e assentos existentes para ida ao treinamento em `HuddleSpace.tsx`, retorno ao posto e reunião em `BoardRoom.tsx`. Antecipar a saída com mudança de olhar, interpolar partida e frenagem, diferenciar leitura, conversa e digitação. Se os assentos acabarem, representar o excedente como equipe remota no painel. Sem construção ou movimentação de racks. Com movimento reduzido, trocar a pose e exibir legenda de estado.

## Testes de aceite

Adicionar casos em `backend/tests/test_it_management.py` e `frontend/e2e/it-management.spec.ts` com a semente `505` e relógio controlado. Aplicar também a matriz comum.

| Dado | Quando | Então |
| --- | --- | --- |
| `standard` sem despesas extras e com atendimento pontual | Fechar 20 turnos | 20 lançamentos de folha e operação totalizam R$ 14.000 e restam R$ 10.000. |
| Um N1 livre com treinamento aceito no tick 10 | Salvar no 15, restaurar e avançar até o 22 | Uma cobrança de R$ 500, um N2 promovido e diária total de R$ 760 apenas no turno seguinte. |
| Turno 6 com o N2 afastado | Solicitar sua atribuição e repetir o mesmo comando de substituição N2 | Atribuição negada, um substituto e apenas R$ 300 debitados. |
| Moral 60, um efetivo abaixo de 20 e um P1 recém-vencido | Fechar e restaurar o resumo duas vezes | Moral 53 nas duas leituras. O mesmo P1 não reduz a moral no turno seguinte. |
| Metas de `standard` atingidas e 95 de 100 encerrados | Fechar o turno 20 com um P2 pendente e repetir em cenário equivalente com apenas P3 pendentes | Derrota no primeiro e vitória no segundo. A interface identifica a condição decisiva. |

## Auditoria e capturas após implementar

Criar `audits/reports/implementacoes/M05/README.md` com versões, sementes, resultados dos testes, fluxo de caixa reconciliado, comparação das três dificuldades e links para evidências. Gravar a ida ao treinamento e a retomada do turno em `audits/reports/implementacoes/M05/evidencias/`.

Em `docs/screenshots/modos/it_management/`, capturar cada cena em `<cena>.png` (inglês) e `<cena>-pt.png` (PT-BR), com o mesmo estado. Conferir espanhol e atualizar índices, READMEs e registro de mudanças segundo o [protocolo](../qualidade/validacao.md).

| Cena | Estado exato |
| --- | --- |
| `shift-planning` | `standard`, turno 1 antes do primeiro tick, quatro efetivos e projeção de R$ 14.000 em despesas. |
| `staff-shortage` | Turno 6, tick 2, afastamento do N2, três novos pedidos e painel de substituição aberto. |
| `monthly-review` | Turno 20, tick 96, balanço com metas, moral, despesas e motivo do resultado. |
