# M07 · Empresa de Suporte

**IncidentZero — IT Support & Operations Simulator**

**Estado: Planejado** · **ID** `M07` · **mode_id** `managed_services`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Proposta e dependências

Dirigir uma prestadora de serviços de TI durante dois meses de 20 turnos úteis cada. Começar com dois clientes, conquistar novos contratos, administrar técnicos compartilhados e evitar cancelamentos. Aceitar uma instituição grande eleva o faturamento e também aumenta a chance de vários clientes precisarem do mesmo especialista ao mesmo tempo.

Implementar após [M05 · Gestão de TI](05-gestao-de-ti.md) (`it_management`). Reutilizar escala, folha, energia, pausas, moral, admissões, treinamento, substitutos, política de distribuição e fechamento diário. Reaproveitar M01 a M03 para o atendimento. Substituir a verba mensal, a agenda de chamados, as metas e os eventos de M05 pelas regras abaixo. Clientes são entidades fictícias da partida e ficam separados dos perfis de jogadores e das contas hospedadas.

## Carteira inicial e catálogo proposto

Cada linha representa uma empresa única da campanha. Usuários indicam o porte atendido. A mensalidade é a receita bruta de 20 turnos ativos. O volume é a quantidade base de chamados por turno, antes dos modificadores de dificuldade. SLA é o percentual mínimo de chamados no prazo para o contrato. Os prazos P1–P4 continuam comuns.

| Cliente · ID | Usuários | Mensalidade | Volume | SLA | Reputação mínima | Efetivos mínimos | Exemplo de demanda |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| Escritório contábil · `accounting` | 15 | R$ 1.500 | 1 | 75% | 0 | 2 | Impressora fiscal indisponível |
| Supermercado · `market` | 40 | R$ 4.000 | 2 | 80% | 0 | 3 | Caixa sem conseguir vender |
| Clínica médica · `clinic` | 80 | R$ 8.000 | 3 | 85% | 65 | 4 | Recepção sem acesso à agenda |
| Faculdade · `college` | 250 | R$ 20.000 | 4 | 85% | 72 | 4 | Laboratório sem rede |
| Indústria · `industry` | 500 | R$ 45.000 | 5 | 90% | 78 | 5 | ERP da produção indisponível |
| Rede de hospitais · `hospitals` | 1.500 | R$ 120.000 | 7 | 95% | 85 | 6 | Indisponibilidade entre unidades |

Começar com os dois primeiros contratos ativos desde a abertura do turno 1, sem taxa de aquisição. Exibir os demais desde a abertura até a contratação, indicando requisitos faltantes. No tutorial, mostrar que mesmo com a clínica os três primeiros clientes rendem R$ 675 por turno ativo frente a R$ 700 de custo inicial. Cumprir a meta de receita pode ainda gerar prejuízo. A equipe inicial de M05 custa R$ 700 por turno com operação incluída. Saldo, lançamentos e contratos são exclusivamente em BRL e centavos inteiros. O orçamento e as transações em US$ do jogo clássico permanecem isolados, sem conversão ou soma ao resultado.

| Dificuldade | Caixa inicial | Reputação inicial | Demanda extra por turno | Clientes ativos mínimos | Receita mensal contratada mínima | CSAT global mínimo |
| --- | ---: | ---: | --- | ---: | ---: | ---: |
| `intern` | R$ 18.000 | 75 | Nenhuma | 3 | R$ 13.500 | 70 |
| `standard` | R$ 14.000 | 70 | 1 P3 | 4 | R$ 33.500 | 75 |
| `chaos` | R$ 11.000 | 65 | 1 P2 e 1 P3 | 5 | R$ 78.500 | 80 |

## Ciclo comercial e operação

1. **Abrir o turno.** Ativar contratos assinados no turno anterior, fixar a lista do dia, carregar pendências e mostrar custo, demanda prevista, riscos e capacidade. Cada contrato tem `contract_id` próprio. Distribuir os volumes em rodízio pela ordem do catálogo, uma ocorrência por cliente a cada rodada, pulando volumes esgotados. Atribuir extras aos clientes ativos por rodízio contínuo entre turnos. Para `n` ocorrências, gerar a de índice `i` a partir de zero no tick `floor(72 × i / n)`. Usar modelos comuns P2 a P4 compatíveis com o cliente e a semente.
2. **Adquirir.** `sign_contract {client_id,offer_id}` requer proposta disponível, reputação, quadro efetivo habilitado hoje, caixa e um turno futuro. Cobrar 10% da mensalidade na assinatura. Permitir uma assinatura por turno. Mostrar receita diária, taxa, carga futura por nível e risco antes da confirmação. A ativação ocorre no próximo turno e a primeira receita apenas no fechamento desse turno. Não contar temporários ou admissões pendentes para elegibilidade. Rejeitar assinatura de cliente ativo, em recuperação, pendente ou cancelado.
3. **Atender.** Vincular cada chamado a um contrato imutável. Exibir fila global e filtros por cliente. Um técnico disponível pertence à prestadora e só executa um trabalho simultâneo, inclusive em campo. Em falha compartilhada, permitir vincular os chamados ao incidente comum, mantendo respostas, evidências visíveis, prazos e confirmações separados por contrato. Uma comunicação a um cliente nunca atende a obrigação de outro. Não expor dados reais ou pessoais.
4. **Medir.** No tick 96, calcular o SLA diário por cliente com os chamados fechados naquele turno e os ainda abertos vencidos. Avaliar o CSAT das confirmações do turno. Dia ruim ocorre se o SLA ficar abaixo do contratado, o CSAT abaixo de 70 ou houver P1 vencido aberto. Basta um desses fatores e cada cliente sofre no máximo uma ocorrência diária. Dia bom exige amostra de SLA e CSAT, ambos no limite ou acima, sem P1 vencido aberto. Dia sem evidência suficiente e sem falha é neutro.
5. **Recuperar ou cancelar.** Após um dia ruim, mudar para `at_risk` e apresentar o motivo. Segundo dia ruim consecutivo cancela o contrato ao fim do dia, após a última receita. Dia bom volta a `active` e zera a sequência. Dia neutro mantém o alerta e interrompe a sequência. `offer_service_credit {contract_id}` é aceito uma vez por contrato em risco durante a campanha. Cobrar 5% da mensalidade imediatamente e zerar a sequência, preservando alerta e métricas. Se voltar a falhar naquele fechamento, a contagem começa em um. Emitir aviso antes de gastar. O crédito não altera SLA ou CSAT.
6. **Reter histórico.** Cancelamento é definitivo para a campanha. Cessar receitas e novas chegadas na abertura seguinte. Manter a obrigação de concluir chamados pendentes, incluindo os P1. Excluí-los de novas avaliações comerciais após o cancelamento e mantê-los nos totais globais de atendimento. Registrar causa, último dia faturado, valor mensal perdido e chamados ainda abertos.
7. **Fechar caixa.** Para cada contrato ativo ou em risco na abertura, lançar `monthly_brl_cents / 20` uma vez por turno efetivamente atendido. Todos os valores do catálogo são divisíveis por 20 em centavos. Aplicar a folha e operação de M05 uma única vez por prestadora. Agrupar despesas diretas por cliente e mostrar custos compartilhados separados. Lucro acumulado = receitas realizadas menos todas as despesas, incluindo folha, aquisições, créditos e visitas. Caixa = saldo inicial mais lucro. Receita mensal contratada é a soma das mensalidades ativas ou em risco após cancelamentos. Ela serve de projeção e jamais entra como pagamento adicional no fechamento mensal.
8. **Atualizar reputação.** Somar 1 ponto se todos os clientes do dia tiveram dia bom. Subtrair 2 por cliente com dia ruim e mais 5 por cancelamento. Limitar a 0–100. Não conceder bônus sem clientes avaliados. Mostrar resumo e pausar após cada turno. No turno 20 apresentar também o demonstrativo do mês e carregar caixa, equipe, risco, acordos e pendências para o mês seguinte.

### Eventos com escolhas concretas

- **Turno 5, tick 0.** Se o supermercado estiver ativo, substituir seu primeiro relato por uma parada de vendas P1. No mesmo tick, se a clínica estiver ativa, antecipar seu primeiro chamado como P2 da recepção. O jogador precisa decidir a ordem de contato e mobilização.
- **Turno 18, tick 36.** Se a faculdade e a indústria estiverem ativas, adicionar um P2 por contrato por falha comum do fornecedor de ERP. O diagnóstico é compartilhado e as duas comunicações têm efeitos independentes.
- **Turno 21, tick 0.** Apresentar à diretoria o primeiro balanço mensal e destacar contratos em risco antes das novas decisões. Preservar datas de vencimento e saldo do turno 20.
- **Turno 35, tick 24.** Se a rede de hospitais estiver ativa, adicionar um P1 de conectividade entre unidades com diagnóstico remoto e contingência N3. Os demais clientes continuam na fila. Nenhum caso contém dados clínicos.

**Derrota** — Após o fechamento diário, encerrar se caixa ficar negativo, moral ou reputação chegar a zero ou se não restar cliente ativo, em risco ou em ativação. **Vitória** — No turno 40, atingir os três mínimos da dificuldade e lucro acumulado positivo, com todos os contratos remanescentes em `active`, sem P1 pendente e SLA acumulado de cada cliente ativo dentro da meta. Ausência de amostra não cumpre uma meta. Qualquer requisito ausente gera derrota com motivo. Mostrar os dois demonstrativos mensais, evolução da carteira, cancelamentos, reincidências e desempenho por cliente.

## Implementação e apresentação

- Conectar `managed_services` a `POST /api/modes/start` e as duas ações comerciais a `POST /api/support/commands`. Em `backend/app/engine/simulator.py`, integrar o serviço comercial à unidade de escrita, ao avanço e à persistência. No servidor, validar conta, partida, revisão, oferta, estado contratual e idempotência. Calcular preços a partir do catálogo versionado. Recusar valores, reputação ou status enviados pelo cliente.
- Guardar no `mode_state` os campos comuns de gestão mais `catalog_version`, `contracts`, `offers`, `opening_contract_ids`, `activation_queue`, `reputation`, `daily_reviews`, `service_credits`, `monthly_reports` e `extra_volume_cursor`. Em cada contrato guardar datas de vigência, referência do cliente, tarifa, meta, situação, sequência de falhas e encerramento. Usar chave única por partida, contrato, tipo e turno para recebimentos. Preservar a trilha completa em save e restauração. Auditar aquisição, ativação, crédito, cancelamento e faturamento. Transmitir ao painel em `support` apenas dados da partida autorizada.
- Em `frontend/src/`, integrar estado, API e tipos em `store/useGameStore.ts`, `services/api.ts` e `types/game.ts`. Criar painel de carteira em `components/dock/` com visão de oportunidades, comparação de propostas, previsão de carga e extrato filtrável por cliente. Preservar `components/modals/CompanyMenu.tsx` para os perfis existentes. Exibir BRL explicitamente nas três línguas e distinguir caixa de receita projetada.
- Em `components/office/ReceptionLobby.tsx` e `BoardRoom.tsx` encenar recepção, reunião de contrato e assinatura. Animar chegada, inclinação de cabeça, entrega do documento e saída com rotas e poses do `RosterDirector.tsx`. No cancelamento, mostrar chamada de encerramento e redução da carteira no painel. Preservar a sala pronta, sem construção ou compra de móveis. Movimento reduzido usa ícone, legenda e estado final. Ganhos e perdas dependem dos eventos do servidor.

## Testes de aceite

Adicionar `backend/tests/test_managed_services.py` e `frontend/e2e/managed-services.spec.ts` com semente `707` e relógio controlado. Executar o [protocolo comum](../qualidade/validacao.md).

| Dado | Quando | Então |
| --- | --- | --- |
| Apenas os dois contratos iniciais, sem extras financeiros | Fechar o turno 1 | Receita de R$ 275, despesa de R$ 700 e resultado de −R$ 425. A carteira mensal indica R$ 5.500. |
| Clínica assinada no turno 1 | Repetir o comando, fechar o turno e avançar ao 2 | Taxa única de R$ 800, zero de receita da clínica no turno 1 e R$ 400 no fim do turno 2. |
| Clínica ativada no início do turno 11 | Fechar o mês e restaurar o resumo | Dez diárias geram R$ 4.000, sem pagamento mensal extra ou alteração do saldo em US$. |
| Supermercado em dia ruim nos turnos 4 e 5 | Fechar o turno 5 sem crédito e abrir o 6 | Há um cancelamento, última receita de R$ 200 no turno 5 e nenhuma chegada ou receita nova desse cliente no 6. |
| Mesmo cenário com crédito no turno 5 | Tentar concedê-lo duas vezes | Débito único de R$ 200, alerta permanece, sequência 1, cliente preservado no turno 6. |
| ERP compartilhado entre dois clientes | Comunicar apenas a faculdade e tentar usar o mesmo técnico em dois trabalhos | Só a faculdade registra resposta e o segundo trabalho simultâneo é recusado. |
| Todas as outras condições cumpridas no turno 40 | Comparar lucro zero com lucro de um centavo | Derrota com zero e vitória com um centavo. |

## Auditoria e capturas após implementar

Produzir `audits/reports/implementacoes/M07/README.md` com parâmetros do catálogo, sementes, elegibilidade de cada proposta, testes de cancelamento, demonstração de início proporcional, livro-caixa conciliado e prova de isolamento entre moedas e contas. Gravar contratação, ativação e recuperação de um cliente em `audits/reports/implementacoes/M07/evidencias/`. Atualizar índices, READMEs e registro de mudanças conforme a validação.

Em `docs/screenshots/modos/managed_services/` registrar cada cena em inglês (`<cena>.png`) e PT-BR (`<cena>-pt.png`). Validar espanhol, teclado e movimento reduzido.

| Cena | Estado exato |
| --- | --- |
| `client-portfolio` | `standard`, turno 1, dois ativos, quatro oportunidades e R$ 5.500 contratados por mês. |
| `clinic-proposal` | Proposta da clínica aberta com 80 usuários, taxa de R$ 800, início no próximo turno e três chamados base. |
| `contract-at-risk` | Supermercado após o primeiro dia ruim, causa do alerta e opção de crédito de R$ 200. |
| `cancellation` | Segundo dia ruim sem crédito, aviso de perda de R$ 4.000 mensais e extrato do último dia. |
| `business-result` | Turno 40 após o tick 96, comparativo de receitas realizadas, despesas, lucro, carteira e metas. |
