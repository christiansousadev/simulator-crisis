# Relatório de validação · B05 · Abertura, seleção e navegação

[Auditorias da expansão](../README.md) · [Revisão integrada](../Q01/README.md) · [M01](../M01/README.md) · [M13](../M13/README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo da primeira entrega · 21/12/2026

| Campo | Registro |
| --- | --- |
| Data, responsável e situação | 21/12/2026 · Claude (Opus 5.5) · **Em validação** — entregue no escopo de M01; itens de carreira, desafio diário e Academia de suporte dependem de M11/M12 |
| Base e revisão avaliada | `b9edb66` + alterações desta entrega |
| Ambiente | Windows 11, Node 22.15.0, Chromium do Playwright 1.63, 1600 × 1000, 1366 × 768, 800 × 500 (equivalente a zoom 200% de 1600 × 1000) e 390 × 844 |
| Alterações | `ModeCatalogModal.tsx` (catálogo por grupos, dificuldade com valores reais, briefing, confirmação de troca, foco e setas), `ModeScene.tsx` (cena curta por jogo com quadro estático em movimento reduzido), `SupportOverlays.tsx` (briefing do turno, resultado, histórico, abandono), `TitleScreen.tsx` (Novo jogo → catálogo; Continuar mostra jogo, dificuldade, turno e meta pendente), `PauseMenuModal.tsx` (reiniciar o jogo, novo jogo pelo catálogo, abandonar), `SaveMenu.tsx` (slot de suporte com jogo, dificuldade, turno, horário e metas pendentes), `useSimulationHolds.ts` (catálogo e briefing seguram o relógio), `utils/supportLaunch.ts` |
| Compatibilidade | Seletor clássico preservado (sete entradas `chapter-*` dentro do clássico); `campaign.spec.ts` e `capture-screenshots.spec.ts` passam a abrir o clássico pelo catálogo |
| Fora do escopo | Entradas “Carreira” e “Desafio diário” (M11/M12) e Academia de suporte (tarefas curtas de triagem, diagnóstico e visita, que dependem de M02/M03); nenhum cartão inativo é publicado |

## Comportamento

- **Novo jogo** abre o catálogo com os itens que `GET /api/modes` lista (jogos validados) agrupados em *Atendimento*, *Operações*, *Crises e desafios* e *Clássico e Livre*. **Clássico e Livre** fecha o catálogo e abre o seletor clássico.
- Fluxo: jogo → dificuldade (valores reais do servidor: chamados, equipe, mínimos, dicas, alcance oculto e recorde pessoal) → briefing (decisão, metas, condições de derrota, duração em 1× e cena) → confirmação de substituição quando há partida ativa (`active_session` do servidor com jogo e tick) → início **pausado** → briefing do turno; “Começar o turno” inicia em 1×.
- Um `request_id` por intenção: duplo clique em iniciar reenvia o mesmo ID e recebe a mesma partida; confirmar uma substituição gera nova intenção.
- Resultado: o que aconteceu, como afetou, o que experimentar; jogar de novo com a mesma semente, histórico e voltar ao menu. Histórico lista as partidas de suporte do perfil (sem recarregar save).
- Estados: carregando, catálogo indisponível com “Tentar de novo”, sem rede (decisão bloqueada e mensagem), enviando (chip na barra), revisão desatualizada (mensagem localizada e atualização do estado) e restauração concluída (estado integral reenviado).
- Na partida a cena continua como área principal: barra superior com hora, turno, tempo restante e metas; fila no dock; painel lateral do chamado sem cobrir a barra superior nem a pausa. Prioridade com forma (◆ ▲ ● ■) e texto além da cor. Anúncio polido por lote de eventos em `#support-announcer`.

## Critérios de aceite

| Critério | Teste ou passos | Esperado | Observado | Resultado |
| --- | --- | --- | --- | --- |
| Conta sem histórico: clássico e depois M01; cancelar troca preserva a sessão | `test_api_start_commands_saves_and_classic_isolation` (409 `active_session`, sessão intacta) e E2E | sem perda | conforme | aprovado |
| Teclado: foco inicial, setas, Enter, Esc | `help-desk.spec.ts` “catalog by keyboard…” | foco no primeiro cartão, setas movem, Enter escolhe | conforme | aprovado |
| Clique duplo em iniciar, modo ausente | `test_api…` (mesmo `request_id` → mesma partida; modo inexistente 404) | sem início duplo | conforme | aprovado |
| Resultado, histórico e retorno ao clássico | `help-desk.spec.ts` “abandon, result, history…” | resultado abandonado, histórico com a partida, `support = null` no livre | conforme | aprovado |
| 1366 × 768 (ES), 390 × 844 (PT-BR) e 800 × 500 (EN, ~zoom 200%) | percurso Playwright: catálogo → caos → briefing → iniciar → chamado → triagem → pergunta | controles alcançáveis por rolagem, sem erro de console | 3 percursos aprovados, console vazio; em 390 px a aba “Registro” era cortada → abas passaram a rolar horizontalmente | aprovado após correção |
| Pares EN/PT-BR de catálogo, dificuldade e briefing | `capture-help-desk.spec.ts` | imagens inspecionadas | 6 imagens | aprovado |

## Evidências visuais

| Cena | Inglês | Português |
| --- | --- | --- |
| Catálogo | [catalog.png](../../../../docs/screenshots/modos/catalog/catalog.png) | [catalog-pt.png](../../../../docs/screenshots/modos/catalog/catalog-pt.png) |
| Dificuldades com valores reais | [difficulty.png](../../../../docs/screenshots/modos/catalog/difficulty.png) | [difficulty-pt.png](../../../../docs/screenshots/modos/catalog/difficulty-pt.png) |
| Briefing antes de iniciar | [briefing.png](../../../../docs/screenshots/modos/catalog/briefing.png) | [briefing-pt.png](../../../../docs/screenshots/modos/catalog/briefing-pt.png) |

Inspeção do espanhol (1366 × 768): catálogo, metas (“Cerrados 0/15”, “SLA Sin muestra / 85%”), painel do chamado (“Alcance desconocido — pregunta al solicitante”, plazos, triaje) e fila sem cortes nem chaves aparentes. Em 390 px a barra superior quebra em duas linhas mantendo pausa e velocidades acessíveis; o minimapa clássico ocupa parte da cena (comportamento já existente).

## Parecer da primeira entrega · 21/12/2026

**Em validação.** O fluxo do catálogo ao resultado está entregue e testado para M01 e para o acesso ao clássico. Para concluir: carreira e desafio diário (M11/M12) e a Academia de suporte.

## Academia de suporte e desafio diário · 22/12/2026

| Campo | Registro |
| --- | --- |
| Situação | **Validada (local)**: os itens pendentes de B05 foram entregues |
| Revisão | `3caa95e` (desafio diário no menu inicial e no catálogo), `8c555e8` (Academia, painel do desafio montado na tela inicial) |
| Alterações | Servidor: `app/engine/support/modes/academy.py`, com três lições registradas no grupo `academy`, cenário `database_dependency` em `technical_investigation.py` e seis casos da lição do banco em `cases.py`. Cliente: grupo “Academia de suporte” no catálogo, cena do jogo de origem, abas de Investigação e Campo para as lições, título “Lição aprovada” no resultado, textos EN/PT-BR/ES |

**Lições** (um único nível, sem XP de carreira; cada uma termina assim que tudo é fechado):

| Lição | Regras de | Plano | Aprovação |
| --- | --- | --- | --- |
| Triagem | Central de Suporte | 4 chamados nos ticks 0, 1, 2 e 4 | primeira triagem com categoria e prioridade reais em todos; tudo fechado; nenhuma recusa |
| Diagnóstico | Investigação Técnica | Rodada 1: ERP lento, pedidos sumidos, folha, relatórios vazios e aplicativo comercial (ticks 0–4) sobre o bloqueio do banco de dados. Rodada 2 (ticks 36–40): a folha vira a permissão de uma única pessoa | 10 fechados, duas recuperações, nenhum caso local aberto. Agrupar o caso parecido gera recusa e aparece no balanço |
| Visita | Suporte Presencial | estação sem imagem e impressora da recepção | as duas visitas resolvidas na primeira ida |

A sala tem cinco racks fixos e não tem modo de construção, por isso não há rack de banco de dados. O diagnóstico confirmado aparece no rack do gateway de API, por onde passam o ERP e os relatórios.

| Verificação | Resultado |
| --- | --- |
| `backend/tests/test_academy.py` (10) | aprovados. Cobrem: lição listada com um nível e fora da carreira; vitória e término antecipado; primeira triagem errada reprovando mesmo depois de corrigida; cinco relatos distintos sem sugestão por texto igual; segunda rodada com o caso local; caso parecido agrupado e recusado; visitas na primeira ida; restauração |
| `frontend/e2e/support-academy.spec.ts` (EN e PT-BR) | aprovados. As três lições abertas pelo catálogo (sem nível padrão ou caos), jogadas pelas decisões de referência (`fixtures/academy-*.json`, idênticas com qualquer semente), resultado “Lição aprovada” |
| Desafio diário pelo menu e pelo catálogo | ver [M12](../M12/README.md) |

| Cena | Inglês | Português |
| --- | --- | --- |
| Grupo Academia no catálogo | [academy-catalog.png](../../../../docs/screenshots/modos/academy/academy-catalog.png) | [academy-catalog-pt.png](../../../../docs/screenshots/modos/academy/academy-catalog-pt.png) |
| Lição de triagem, 08h15 | [triage-lesson.png](../../../../docs/screenshots/modos/academy/triage-lesson.png) | [triage-lesson-pt.png](../../../../docs/screenshots/modos/academy/triage-lesson-pt.png) |
| Lição de diagnóstico, 08h40: a primeira rodada recuperada com os cinco relatos vinculados e a leitura “as consultas esperam cada vez mais por bloqueios” | [diagnosis-lesson.png](../../../../docs/screenshots/modos/academy/diagnosis-lesson.png) | [diagnosis-lesson-pt.png](../../../../docs/screenshots/modos/academy/diagnosis-lesson-pt.png) |
| Lição de visita, aba Campo | [visit-lesson.png](../../../../docs/screenshots/modos/academy/visit-lesson.png) | [visit-lesson-pt.png](../../../../docs/screenshots/modos/academy/visit-lesson-pt.png) |
| Resultado da lição de diagnóstico | [lesson-result.png](../../../../docs/screenshots/modos/academy/lesson-result.png) | [lesson-result-pt.png](../../../../docs/screenshots/modos/academy/lesson-result-pt.png) |

**Parecer:** B05 **validada localmente**. Catálogo, carreira, desafio diário e Academia estão entregues; a ajuda e o glossário atuais foram preservados.

## Histórico e recordes pessoais · 22/12/2026

Na revisão do Codex sobre `0e98af6`, o catálogo escolhia o recorde pelo volume fechado e pelo SLA em todas as modalidades. Os modos com placar já guardavam os critérios de desempate em `result.summary.ranking_key`, mas o catálogo ignorava essa informação e lia o total em uma chave inexistente. O histórico anterior oferecia apenas uma tabela de indicadores.

O [cálculo dos recordes](../../../../backend/app/engine/support/records.py) agora consulta o placar gravado pelo servidor. Novas partidas guardam o total de `summary.score.total` também na coluna `score`. Para registros antigos com a coluna nula, a leitura consulta o resumo original. Uma partida sem chave de desempate continua consultável e fica fora da classificação dos jogos com pontos.

| Tela | Comportamento verificado |
| --- | --- |
| Catálogo | Mostra o recorde do grupo elegível jogado mais recentemente em cada dificuldade, na versão vigente. O cartão identifica a semente quando ela define o grupo. Em Sobrevivência também identifica vitória ou derrota. |
| [Histórico](../../../../frontend/src/components/support/SupportOverlays.tsx) | Apresenta as últimas 30 partidas do perfil em ordem cronológica inversa. A posição se refere ao grupo inteiro, inclusive partidas anteriores a essa página. Abrir uma linha mostra objetivos, indicadores e orientações sem restaurar um slot. Em M10 os turnos completos substituem os indicadores parciais da última equipe. |
| Desafio diário | Exibe data, tentativa oficial ou treino e pontos da edição. Ao expandir, o jogador vê separadamente o resultado do jogo base e a meta extra. Partidas diárias e abandonos ficam fora dos recordes dos jogos avulsos. |

[M08](../M08/README.md), [M09](../M09/README.md) e [M10](../M10/README.md) detalham grupos e desempates. O cálculo se limita ao histórico pessoal. A posição indica quantas partidas têm resultado estritamente superior, mais um. Dois primeiros lugares empatados são seguidos pela terceira posição.

### Testes específicos dos recordes

- Em `backend/`, `.\.venv\Scripts\python.exe -B -m pytest -p no:cacheprovider tests/test_support_records.py -q` aprovou [quatro testes](../../../../backend/tests/test_support_records.py) com dados descartáveis. A primeira execução dos três casos de classificação emitiu um aviso de permissão na gravação do cache de IDs. As execuções seguintes dispensaram esse cache. O primeiro teste de integração de M10 parou no balanço do primeiro turno. Após incluir a ação de continuar, o motor produziu duas derrotas e o teste conferiu a comparação salva no resultado.
- Em `frontend/`, `node node_modules/vitest/vitest.mjs run --maxWorkers=1 src/components/support/SupportHistory.test.tsx` aprovou [sete casos](../../../../frontend/src/components/support/SupportHistory.test.tsx) em jsdom. A revisão cobriu consulta sem troca de sessão e a comparação com a melhor derrota anterior de M10 em EN, PT-BR e ES. Incluiu ainda uma vitória base com derrota na meta diária.
- Ruff passou em quatro arquivos e ESLint em onze arquivos com `--max-warnings=0`. Esses onze testes de recordes são adicionais ao recorte de 61 da navegação abaixo. Os testes específicos não mediram latência em históricos muito longos.

## Revalidação da navegação e da continuidade · 22/12/2026

Revisão do Codex sobre a base `0e98af6` com alterações locais. A análise do fluxo de jogo identificou situações em que o jogador podia perder a variante da partida ou a seleção atual.

| Fluxo | Correção | Cobertura desta revisão |
| --- | --- | --- |
| Abertura | A dica do desafio diário mostra a troca à meia-noite UTC nos três idiomas. O painel mantém as condições completas. | Revisão das chaves EN, PT-BR e ES |
| Troca de modo | A seleção do clássico, a carreira e o desafio mantêm a pausa ao sair do catálogo. Uma nova partida diária só substitui outra após a confirmação do identificador informado pelo servidor. | `shortcutRouting.test.ts`, `DailyPanels.test.tsx` |
| Retomada | O perfil com desafio diário em andamento retoma a mesma tentativa. A interface diferencia tentativa oficial e treino e bloqueia gravar ou carregar slots durante o desafio. | `DailyPanels.test.tsx` |
| Reinício | Outra tentativa de carreira mantém a missão. Repetir o desafio envia a edição correspondente. A Central avulsa preserva a semente e a escolha de imprevistos. | `support.test.ts` |
| Comandos | Uma decisão pendente não passa para a próxima partida. Uma resposta atrasada não substitui um jogo recém-aberto. Um quadro antigo da mesma partida não desfaz uma ação já reconhecida. Restaurar um slot com revisão superior pode recuar o relógio. | `supportCommands.test.ts` |
| Fila | A Central permite filtrar a prioridade declarada ou conhecida. Desmarcar o agente recupera a fila geral. O escalonamento envia o nível superior realmente disponível no seletor. | Revisão de `SupportDock.tsx`, `TicketPanel.tsx` e do contrato do servidor |

### Execução focada

Windows, Node 24.24.0 e Vitest 5.1.2. A partir de `frontend/`, executar em PowerShell o mesmo recorte.

```powershell
node node_modules/vitest/vitest.mjs run --maxWorkers=1 src/hooks/shortcutRouting.test.ts src/utils/supportCommands.test.ts src/components/support/support.test.ts src/components/support/DailyPanels.test.tsx src/components/modals/ScenarioBuilderModal.test.tsx
```

Na primeira execução local, 61 testes passaram em cinco arquivos. Após essa execução, [M12](../M12/README.md) acrescentou cinco casos ao arquivo `DailyPanels.test.tsx`. ESLint aprovado em 22 arquivos selecionados com `--max-warnings=0`. As verificações de interação do desafio e da confirmação do clássico usam React Testing Library em jsdom. As contagens deste recorte estão incluídas nas execuções integrais que utilizam os mesmos arquivos e devem ser reportadas separadamente.

As capturas, o percurso completo no navegador, a homologação hospedada e a avaliação de produção têm escopo próprio. Consultar a [galeria](../../../../docs/screenshots/README.md), o [índice de auditorias](../README.md) e os relatórios de [M12](../M12/README.md) e [M13](../M13/README.md).
