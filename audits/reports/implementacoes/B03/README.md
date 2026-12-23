# Relatório de validação · B03 · Equipe e animações

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M01](../M01/README.md) · [Direção de arte](../../../../docs/art-direction/ART_DIRECTION.md) · [Comportamento](../../../../docs/art-direction/BEHAVIOUR_SYSTEM.md) · [Animação](../../../../docs/art-direction/ANIMATION_SYSTEM.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md)

## Identificação e escopo

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Validada no escopo de M01**; visita (M03), plantão (M04) e reuniões (M05/M08) usarão estes componentes em suas entregas |
| Base e revisão avaliada | `b9edb66` + alterações desta entrega |
| Ambiente | Windows 11, Intel UHD Graphics (Direct3D11 via ANGLE), Chromium do Playwright 1.63, 1600 × 1000 |
| Alterações | Servidor: agentes em `support.agents` (ID estável, nome, nível, papel, especialidades, modo de trabalho, energia, reserva), tarefas com início/fim, pausa (`schedule_break`), cobertura mínima, +1 tick abaixo de 20 de energia, uma tarefa por agente. Cliente: `office/supportRoster.ts` (agente → ator do escritório e `duty`), `behaviour/{types,lifeSim,tasks,officeLife}.ts`, `RosterDirector.tsx`, `PathfindingEmployee.tsx` (texto de nível/estado e atividades sentadas), `characters/animator.ts` (`deskCallPose`, `deskReliefPose`, `deskCallOverPose`), `utils/officeClock.ts::sceneHour` |
| Compatibilidade | Roteiro clássico (`rosterPlan.ts`, contratações) intacto; sem `telemetry.support` nada muda |
| Fora do escopo | Deslocamento com maleta e intervenção no rack (M03), reunião e ansiedade coletiva (M05/M08), plantão remoto (M04) |

## Regras do servidor

- Energia 0–100: −1 por tick de trabalho efetivo, +12 por tick de pausa; fila, espera e jogo pausado não alteram. Abaixo de 20 no **início** de uma tarefa, +1 tick (mostrado na solução antes da confirmação: “+5 min (cansaço)”); nunca recalculado no meio.
- Pausa de 3 ticks para agente livre; recusada se não sobrar ninguém de serviço fora de pausa (`coverage_required`) ou se a energia já é 100 (`agent_rested`).
- Uma tarefa por agente; atribuição, pausa e duas abas competem pela mesma revisão.

| Dado da ficha | Teste | Esperado | Observado |
| --- | --- | --- | --- |
| Energias 19 e 20, tarefas de 3 ticks em 8 | `test_three_tick_tasks_from_the_contract` | fim 12 e 11, energias 15 e 17 | conforme |
| Pausa em 8 com energia 19, salvar em 9 e restaurar até 11 | `test_break_recovery_survives_save_and_restore` | 55, um único retorno | 31 → 43 → 55, um `break_finished` |
| Mesmo agente em duas abas | `test_two_tabs_same_agent_only_one_decision` | só uma decisão | 2ª recusada (`stale_revision`), sem reserva residual |
| Mesma semente e decisões com qualidades diferentes e movimento reduzido | `test_same_seed_and_decisions_reproduce_the_game` | mesmo resultado | blocos idênticos; o cliente não participa das regras |

## Do chamado à cena

| Estado confirmado no servidor | Atuação | Verificação |
| --- | --- | --- |
| Chamado atribuído (`assigned`) | sentado, mão no headset/fone ao ouvido, cabeça inclinada, acenos irregulares com fase própria, mão livre anota | quadros `phone-1x-*`, `phone-5x-*`; sonda `state: sit` (não digita) |
| Atendimento em andamento | mesma postura sem a mão no ouvido (escuta) | sonda `1x:listening` |
| Solução em execução | digitação | sonda `typing-fix: type` |
| Confirmação aceita (tick corrente) | recosta, mãos atrás da cabeça, 2,6–3,6 s | quadros `relief-1x-*` |
| Escalonamento | gira o tronco e levanta a mão chamando o colega | teste unitário de `supportDuty` |
| Pausa confirmada | levanta, vai à máquina de espresso do lounge, bebe com a caneca, volta à mesma cadeira | `coffee-break.webm`, `break-walk-*`, `break-return-*` |
| Livre | rotina do escritório vivo (digitação, olhares, conversas ambientes) | vídeos |

Prioridades: trabalho confirmado deixa o ator `pinned` (passeio encerrado); a troca de `duty` encerra a pose da mesa na hora, sem interromper uma caminhada em curso. Um ator por ID (`A-01`…), as mesmas IDs no mapa, na lista e no retrato. “Localizar no escritório” usa `requestLocateActor`.

## Problemas encontrados e corrigidos

1. **Iluminação** seguia o relógio clássico (às 09:35 do turno o escritório escurecia). Corrigido com `sceneHour()`.
2. **Pausa virava passeio:** a rotina de descanso escolhia tarefas da biblioteca (ex.: conversa no café da ala leste, ~20 tiles). Corrigido: pausa confirmada só executa o descanso padrão e prefere o espresso do lounge (`lounge-coffee`). Medido depois: 9,2 tiles em 5,3 s (1,76 tiles/s, caminhada; antes chegava ao café leste).
3. **Escritório sempre “atento”:** qualquer P2 aberto acelerava todos. Agora só P1 ou prazo violado elevam o ritmo da equipe.

## Limitação observada (pré-existente)

A velocidade instantânea das sondas mostra picos nas transições de trecho (até 6,3 tiles/s no suporte e 4,2 tiles/s no clássico ao entrar pela recepção), o que faz a marcha ser classificada como “corrida” por alguns quadros, embora a média seja de caminhada (1,76 e 1,48 tiles/s). O mesmo ocorre no modo clássico, então não é regressão desta entrega; fica registrado para Q01.

## Medições

GPU real (Intel UHD, ANGLE/D3D11), qualidade automática (estabilizou em `low`), 1600 × 1000, aquecimento 25 s, amostra 8 s. Renderização por software (SwiftShader) não executada nesta entrega.

| Cenário (3 execuções, mediana) | FPS médio | FPS mín | p95 ms | p99 ms | Heap MB | Nós SVG | Pessoas | Hz/personagem | Custo de animação ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `support-desk` (caos, 3 agentes, 2 em atendimento) | 51,3 | 15 | 33,4 | 50 | 35,6 | 9705 | 13 | 13,2 | 2,2 |
| `support-desk-5x` | 57,1 | 15 | 16,8 | 33,4 | 40,1 | 9723 | 13 | 12,4 | 1,8 |
| `staff-8` (clássico) | 27,3 | 6,7 | 83,4 | 116,7 | 31,6 | 10595 | 18 | 9,3 | 3,3 |
| `staff-max` (clássico) | 13,5 | 5 | 183,4 | 199,9 | 57,5 | 15161 | 50 | 1,7 | 3,9 |

Os números clássicos dessa primeira execução ficaram muito abaixo da linha de base de 15/12 (51,5 e 38,8 FPS). Para separar regressão de variação do ambiente, a revisão base `b9edb66` foi medida **na mesma sessão**, alternando com a versão atual ([tabela](evidencias/bench/ab-base-vs-current.md)): `staff-8` base 41,4 e 44,6 × atual 36,8 e 40,4; `staff-max` base 32,7 e 30,7 × atual 31,5 e 25,2. Script (145–170 ms/s) e recálculo de estilo (126–195 ms/s) por segundo são equivalentes nos dois lados e nenhum caminho por quadro do clássico mudou (os seletores novos retornam cedo sem `support`). A diferença média (~10%) está dentro da dispersão entre rodadas observada no mesmo código (27,3 → 39,5 FPS em `staff-8`). Conclusão: sem regressão demonstrada; repetir em Q01 com 5 execuções e máquina ociosa. A cena de suporte (13 pessoas) roda acima de 50 FPS nesta GPU.

## Evidências

| Arquivo | Conteúdo |
| --- | --- |
| [help-desk-1x.webm](evidencias/help-desk-1x.webm) | sequência contínua em 1×: chamado, ligação, escuta, digitação, confirmação e alívio, câmera seguindo A-01 |
| [help-desk-5x.webm](evidencias/help-desk-5x.webm) | a mesma sequência em 5× |
| [coffee-break.webm](evidencias/coffee-break.webm) | pausa: levantar, caminhar ao espresso, beber, voltar |
| [sequences/](evidencias/sequences/) | 36 quadros: `call-1x`, `phone-1x`, `phone-5x`, `relief-1x`, `break-walk`, `break-return` |
| [reduced-motion-team.png](evidencias/reduced-motion-team.png) | movimento reduzido: postura estática, estado e chamado no painel da equipe |
| [actor-probes.json](evidencias/actor-probes.json) | sondas `__IZ_ACTORS__` por fase (estado, posição, pés apoiados) |

Rodar novamente: `CAPTURE_EVIDENCE=1 npx playwright test capture-support-evidence` em `frontend/`.

## Parecer

**Validada no escopo de M01.** Regras de equipe no servidor e atuação no escritório refletem o estado confirmado, com alternativa em movimento reduzido e sem bloquear decisões pela animação.

## Revalidação local da cena e dos estados da equipe · 22/12/2026

Revisão do Codex sobre a base `0e98af6` com alterações locais. O primeiro relatório corresponde à entrega de M01. As visitas, a passagem de plantão e as reuniões têm registros próprios em [M03](../M03/README.md), [M04](../M04/README.md), [M05](../M05/README.md) e [M08](../M08/README.md).

A integração com [B04](../B04/README.md) conectou `supportEvents.ts`, `LightingDriver.tsx` e `ReceptionLobby.tsx` à projeção pública do servidor. O desenho dos racks, os caminhos, a posição dos móveis e os prazos da simulação foram preservados.

| Condição reproduzível em `help_desk`, `standard`, `options.events=true` | Efeito esperado | Verificação local |
| --- | --- | --- |
| Semente 1, primeiro imprevisto no tick 6 | Iluminação de emergência durante a decisão e até o fim do bloqueio de energia ou do trabalho de contingência | O aviso prévio não aciona a luz. A tarefa de reserva e o limite exclusivo de `blocked_until` foram testados. |
| Semente 9, primeiro imprevisto no tick 6 | Dois visitantes nas poltronas existentes durante a admissão. Após a decisão, ocupação determinada pelos chamados abertos | Teste de liberação individual. A segunda pessoa permanece no mesmo assento quando a primeira confirma. |
| Semente 5, primeiro imprevisto no tick 6 | Volta das férias utiliza as mesmas poltronas | A carta inicial foi confirmada pelo gerador do servidor. A projeção é compartilhada com admissões. |

As sementes foram conferidas com `SupportRun.create`. Os testes de projeção usam estados controlados no [arquivo de testes do suporte](../../../../frontend/src/components/support/support.test.ts). Também foi verificada a tradução EN, PT-BR e ES das tarefas de visita, coleta de evidências, revisão de hipótese, recuperação, energia de reserva, fechamento e integração de funcionários.

O [recorte de validação B05](../B05/README.md) passou em 61 testes, incluindo os de B03. Este recorte verifica estados e transições por código. O material de movimento e as medições de FPS acima pertencem à rodada de 21/12. A [comparação da Q01](../Q01/README.md#desempenho-do-escritório) acrescentou cinco repetições por cenário em cada versão, com os outros navegadores de teste encerrados. A versão revisada registrou 47,4 FPS com 18 pessoas, 37,7 com 50 e 57,0 na Central em 5×. Com 50 pessoas houve adiamento de pelo menos uma pose em cada quadro e a mediana do heap subiu de 31,6 para 54,2 MB. A [captura atual da alternativa com movimento reduzido](../Q01/evidencias/reduced-motion-team.png) mostra os indicadores individuais de B02.
