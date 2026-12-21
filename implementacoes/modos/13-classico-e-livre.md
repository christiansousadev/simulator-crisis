# M13 · Clássico e Livre

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada** (local, 21/12/2026 · [relatório M13](../../audits/reports/implementacoes/M13/README.md)) · **ID** `M13` · **mode_id** `classic`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Escopo da entrega

A campanha, o modo livre e os cenários personalizados **já são jogáveis**. M13 planeja integrar essas experiências ao novo menu, preservar o acesso às partidas anteriores e verificar que o comportamento continua igual. O jogador segue responsável por manter os cinco serviços disponíveis, investigar incidentes, mobilizar engenheiros e administrar custos, SLA e orçamento de erro no escritório pronto.

Aplicar os contratos de [B01 · Motor e persistência](../base/01-motor-e-persistencia.md) e B05 · Menu e navegação do [índice](../README.md). `classic` é uma chave do catálogo de navegação. Usar o motor atual e suas rotas. Manter `SCENARIO_REGISTRY` para os seis cenários de campanha. Dispensar um novo controlador de suporte, uma cópia das regras, uma nova moeda e uma migração obrigatória dos saves clássicos.

## O que preservar no seletor

O servidor publica o catálogo em `backend/app/api/v1/scenarios.py` e a ordem está em `frontend/src/utils/campaign.ts`. Consultar `GET /api/scenarios/catalog?player_id=…` ao abrir o seletor. Usar `unlocked`, `unlock_requirement` e `best_record` retornados para o perfil vigente. Destacar a primeira missão liberada sem vitória e, na ausência dela, o modo livre. Contar vitórias somente nas seis missões.

| Ordem | Identificador de cenário | Janela em ticks | Referência para regressão no motor atual |
| --- | --- | ---: | --- |
| 1 | `black_friday_rush` | 48 | Pico de tráfego. SLA final ≥ 99%. |
| 2 | `chaos_engineering_drill` | 40 | Exercício de falhas com zero infrações regulatórias registradas na janela. |
| 3 | `ransomware_infiltration` | 60 | Impedir que `srv-payment` esteja simultaneamente comprometido e fora do ar. Essa combinação pode causar derrota antecipada. |
| 4 | `ddos_global` | 52 | Disponibilidade do gateway ≥ 80%, nenhum incidente de pagamento aberto por mais de 6 ticks e SLA final ≥ 99%. |
| 5 | `deployment_rollback` | 40 | Autenticação e busca saudáveis ao final, orçamento de erro restante > 20% e SLA final ≥ 99%. |
| 6 | `third_party_outage` | 45 | Na recuperação do provedor, satisfação ≥ 40%, saldo positivo e latência média de autenticação e gateway < 500 ms. Encerramento antecipado possível. Sem recuperação até o limite, derrota. |

Usar o quadro para testar `evaluate_victory()` de `backend/app/engine/scenarios/`. O briefing, os objetivos em andamento e o resultado têm funções diferentes. Por exemplo, a Black Friday registra violações intermediárias e verifica o SLA final para a vitória. No rollback, o checklist incentiva triagem e recuperação antes da hora 38. A avaliação terminal usa as condições da tabela. Documentar divergências encontradas na auditoria antes de qualquer mudança de balanceamento. A interface deve exibir o resultado emitido pelo motor.

- **Sétima opção.** `chapter-sandbox` é o modo livre. Manter `sandbox` como referência de apresentação e histórico. No reset, omitir `scenario_id` ou usar `null`. O motor opera sem cenário ativo. Há sete elementos `[data-testid^="chapter-"]` com o catálogo completo.
- **Personalizado.** Manter um botão separado para `ScenarioBuilderModal.tsx`. O editor configura duração, risco, limites financeiros, dívida técnica inicial e falhas simuladas nos serviços existentes. Não incluir uma oitava missão, edição do escritório, compra de espaço, construção ou reposicionamento de racks.

## Relógio, finanças e resultado

Usar os valores reais de `DIFFICULTY_PRESETS` em `backend/app/engine/simulator.py`. Preservar a dificuldade do perfil e da partida restaurada. O padrão do motor em uma partida nova é `standard`.

| Dificuldade | Caixa inicial clássico | Multiplicador de risco |
| --- | ---: | ---: |
| `intern` | US$ 320.000 | 0,7× |
| `standard` | US$ 250.000 | 1,0× |
| `chaos` | US$ 180.000 | 1,4× |

- Um tick clássico representa uma hora virtual. Em 1× o intervalo normal é de um segundo real. Manter pausa e velocidades 1×, 2× e 5×. O turno de 96 ticks e os indicadores de chamados ficam restritos aos jogos de suporte.
- No modo livre, o risco passa de 65% a 115% da taxa escolhida ao longo de 360 ticks. A receita operacional é de US$ 400 por tick com saldo positivo, mais US$ 75 se o SLA for ≥ 99,9%. Comparar os lançamentos antes de deduzir custos. A vitória exige pelo menos 720 ticks e SLA ≥ 99%. Se chegar à hora 720 abaixo do limite com caixa positivo, continuar a operação até atender à meta ou falir.
- No personalizado, seguir `CustomScenarioConfig` em `backend/app/schemas/scenario.py`. A API aceita duração de 10 a 100.000 ticks, risco de 0 a 20 e até 50 eventos com `0 ≤ at_tick < duration_ticks` em serviços canônicos. O piso financeiro deve ser não negativo, inferior a US$ 250.000 e ao saldo inicial efetivo. Permitir somente os ajustes iniciais aceitos pelo esquema. Vencer ao completar a duração acima do piso e perder ao atingi-lo. Um personalizado longo pode ultrapassar o tick 720.
- Em todos os tipos, `_evaluate_session_status` dá precedência à falência por saldo ≤ 0. O cenário ativo decide o próprio resultado em seguida. Conservar em histórico a distinção entre `scenario_defeat` e `bankrupted`, mesmo quando o estado terminal em tela usa `bankrupted` para ambos. Manter conquistas, prestígio, recordes e relatório pós-partida do clássico.

## Fluxo técnico e visual planejado

1. Na futura resposta de `GET /api/modes`, apresentar a entrada `classic`. Ao selecioná-la, abrir `frontend/src/components/modals/ScenarioSelectModal.tsx` a partir de `TitleScreen.tsx`. Conservar `Continuar`, acesso aos slots e retorno pelo teclado. Abrir e cancelar o seletor deve preservar a partida ativa. Pedir confirmação antes de substituir uma partida em curso. Em indisponibilidade do catálogo, indicar o erro e permitir tentar novamente sem criar uma partida por engano.
2. Passar a escolha a `frontend/src/utils/launchFlow.ts`. Para campanha e livre, usar `launchScenario` com `POST /api/session/reset`, perfil, dificuldade e identificador quando aplicável. O valor `classic` nunca é enviado como `scenario_id` nem como jogo de suporte em `POST /api/modes/start`. Para personalizado novo, usar `launchCustomScenario` e `POST /api/scenarios/custom/load` com perfil e dificuldade na consulta. Repetir `scenario_id="custom"` no reset somente se já existir configuração personalizada ativa.
3. Preservar a coordenação de pausas com `simPause.ts`, `ScenarioBriefingModal.tsx` e o menu anterior. Consultar `GET /api/scenarios/active` e `GET /api/session/state` para sincronizar briefing, objetivos e HUD. Não avançar entre a saída do menu e o início autorizado. Manter o comportamento de reinício rápido. Tratar falha de lançamento sem fechar o seletor nem sobrescrever o estado anterior.
4. Na transição de suporte para clássico, limpar projeções de fila e comandos pendentes após confirmação do servidor. Em `/ws/telemetry` e no estado HTTP, `support` deve ser ausente ou nulo. Ignorar quadros atrasados da partida anterior. Barrar ações de suporte durante o clássico. Preservar o orçamento em US$ separado de qualquer caixa em reais.
5. Reaproveitar o escritório, operadores, rede, War Room e relatórios. Nos cinco racks de `officeGeometry.ts`, preservar as posições de `srv-auth`, `srv-payment`, `srv-api-gw`, `srv-search` e `srv-notify`. A transição do menu ao briefing pode usar uma entrada suave de câmera. Em movimento reduzido usar corte direto com foco no título. Verificar animações de atendimento, deslocamento e retorno existentes após pausa, troca de modo e carregamento. Localizar navegação, mensagens e nomes em inglês, PT-BR e espanhol.

## Compatibilidade de partidas

- Manter `SaveMenu.tsx` e os três slots de `backend/app/api/v1/saves.py`. Usar `GET /api/saves?player_id=…`, `PUT /api/saves/{slot}` e `POST /api/saves/{slot}/load`. Salvar exige uma operação não terminal do perfil atual, pausada após pelo menos um tick. Carregar exige pausa. Confirmar sobrescrita ou restauração antes da mutação.
- Interpretar ausência de `runtime_json.support` como clássico. Preservar `run_id`, tick, dificuldade, saldo, janela do SLA, incidentes, entrevistas, objetivos, equipe, auditoria, eventos já disparados e configuração personalizada. Retomar em pausa. Validar formato e versão antes da substituição. Um slot incompatível permanece identificado na lista e recuperável, sem alterar a partida ativa.
- Separar os perfis locais conforme o comportamento existente. No hospedado, manter o contexto por conta de B01 mesmo quando os perfis usam o mesmo texto de `player_id`. Não reutilizar o histórico clássico para liquidar recompensas de outros modos.

## Aceite de regressão

Antes de alterar a navegação, registrar o comportamento atual em fixtures reproduzíveis. Ampliar `frontend/e2e/campaign.spec.ts` para passar pelo novo menu, mantendo as verificações existentes. Aproveitar `backend/tests/test_new_scenarios.py`, `test_custom_scenario_injections.py`, `test_saves.py` e `test_hosted.py`. Testar cada capítulo com perfil elegível, em cada dificuldade, e verificar bloqueios em perfil novo.

| Dado | Quando | Então |
| --- | --- | --- |
| Perfil novo e catálogo completo | Abrir Clássico, selecionar o capítulo 6 e depois o primeiro | Sete opções, capítulo 6 bloqueado e primeira missão disponível. O editor permanece separado. |
| Black Friday em `intern` | Abrir o briefing e aguardar dois intervalos do relógio | Tick 0, orçamento inicial de US$ 320.000 e simulação pausada até iniciar. |
| Livre com saldo positivo | Avaliar o tick 720 com SLA 98,99% e o 721 com 99% | Segue no primeiro e vence no segundo. Um cenário personalizado de 800 ticks com saldo acima do piso continua em ambos. |
| Personalizado com evento já disparado | Gravar e carregar o slot 3, avançar e repetir a partida | Na retomada o evento não se repete. No reinício a agenda original volta a valer. |
| Modo livre ativo | Pedir reset com `scenario_id="sandbox"` ou pedir repetição de `custom` | Respectivamente 422 e 409, sem substituição da sessão. |
| Slot 2 clássico de versão compatível anterior à expansão | Abrir suporte, pausar e restaurar o slot | Mesmo `run_id`, tick, dificuldade, objetivos e saldo do clássico, sem fila de chamados, em pausa. |
| Duas contas hospedadas com o mesmo `player_id` | Salvar no mesmo número de slot e retomar cada conta | Cada uma recupera seus próprios dados, histórico e telemetria. |
| Falha financeira e vitória de cenário no mesmo tick | Encerrar e atualizar a página | Uma única falência registrada, sem vitória ou recompensa duplicada. |

## Auditoria e capturas futuras

Após integrar, criar `audits/reports/implementacoes/M13/README.md`. Registrar revisões antes e depois, matriz de capítulos e dificuldades, versões de save, resultados de restauração e eventuais diferenças entre checklist e avaliação final. Em `audits/reports/implementacoes/M13/evidencias/` gravar a troca clássico → suporte → clássico e o carregamento de um personalizado em pausa. Manter as evidências históricas do jogo atual.

Produzir pares `<cena>.png` em inglês e `<cena>-pt.png` em português brasileiro em `docs/screenshots/modos/classic/`. Validar espanhol, teclado e preferência por movimento reduzido. Atualizar a galeria, os dois READMEs e os relatórios aplicáveis conforme a [validação](../qualidade/validacao.md).

| Cena | Estado exato |
| --- | --- |
| `chapter-select` | Seletor de perfil novo com as seis missões, modo livre, bloqueios e acesso separado ao editor. |
| `classic-briefing` | Black Friday em `intern`, tick 0, briefing aberto e relógio parado. |
| `sandbox-office` | Livre em `standard`, após o primeiro tick, escritório com cinco racks, SLA e orçamento em US$. |
| `custom-config` | Editor com duração de 60 ticks e evento em `srv-auth` no tick 10. |
| `restored-checkpoint` | Slot 2 restaurado em Black Friday, dificuldade `intern` e HUD pausado com o tick gravado. |
