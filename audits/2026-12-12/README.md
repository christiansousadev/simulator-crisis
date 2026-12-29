# IncidentZero | Auditoria técnica e funcional

**12 de dezembro de 2026** · Branch `main` · Revisão `f66610ab8f49e0df74abb508be9831127f1e0150` · Windows · Português do Brasil

[Inventário dos documentos e capturas](DOCUMENTOS.md) · [Verificações reproduzíveis](verificar_original.py) · [22 observações em JSONL](observacoes.jsonl)

## Revalidação posterior

**[Resultado das implementações e dos testes](VALIDACAO.md)** · [36 evidências atuais](revalidacao.jsonl) · [Galeria atual](../../docs/screenshots/README.md)

O texto abaixo registra o ponto de partida em `f66610a`. As constatações, os números, os alertas e as referências de linha desse parecer descrevem aquela revisão. Use [verificar.py](verificar.py) para reproduzir as observações da versão atual. A cópia do ensaio original permanece disponível para comparar revisões.

## Parecer inicial

O IncidentZero funciona como demonstração local de gestão de crises. O caminho básico entre abertura, escritório, incidente, ação e atualização da tela funciona no navegador. **Recomendo condicionar a próxima entrega com progresso persistente à correção do isolamento dos testes, da recuperação de partidas e da integridade da trilha de auditoria.** Uma partida temporária no tick 37 voltou ao tick zero após um teste avulso que passou. Uma retrospectiva omitiu US$ 600 de um total simulado de US$ 2.400.

Há **9 achados de prioridade alta, 14 de média e 4 de baixa**. Agrupei manifestações da mesma causa para facilitar a correção. A prioridade considera o uso declarado de um operador local. Alta significa perda de dados, paralisação, atribuição incorreta ou resultado central pouco confiável. Média cobre fluxos específicos, limitações de operação e divergências com efeito visível. Baixa cobre manutenção, apresentação e documentação. Os valores em dólares correspondem à economia fictícia do jogo.

| Decisão | Fundamentação |
|---|---|
| Demonstrar em estação local | Viável com instância descartável, um perfil de jogador e cópia de segurança separada. |
| Usar o histórico como avaliação do desempenho do jogador | Adiar até conciliar ações, dossiê, entrevista e carreira. |
| Divulgar o serviço em rede ou operar com vários jogadores | Fora do modelo atual. A sessão é compartilhada e os comandos não têm autenticação. |
| Considerar o pipeline integralmente aprovado | Pendente. Um E2E ainda falha em duas tentativas. Uma medição independente confirmou o movimento dos personagens. |

### As nove prioridades altas em uma página

| ID | Constatação | Primeira mudança recomendada |
|---|---|---|
| A01 | Um teste avulso substituiu a partida sentinela | Criar e validar o banco de teste antes dos imports |
| A02 | O início e o fim da partida perdem eventos | Separar o encerramento da abertura em ordem transacional |
| A03 | O segundo reset apaga incidente em quarentena | Isolar também as chaves dos serviços históricos |
| A04 | O snapshot atrasado reverteu um reconhecimento | Ordenar gravações e recusar revisões antigas |
| A05 | A saída de um cliente interrompeu a transmissão | Publicar para uma cópia da lista e supervisionar o relógio |
| A06 | Um observador assumiu a carreira do operador | Fixar o dono na criação da partida |
| A07 | O relatório omitiu 25% do custo no caso reproduzido | Incluir a redução de tráfego entre as despesas atribuíveis |
| A08 | A saudação determinou o veredito offline | Avaliar respostas posteriores a cada pergunta |
| A09 | Mesmo o cenário econômico otimista ficou sem caixa no modo padrão | Rever a receita e a meta mensal em conjunto |

## Como a aplicação funciona

1. **Entrada.** `start.ps1`, `start.sh`, Makefile ou Compose iniciam React/Vite e FastAPI. `backend/app/main.py:19–50` aplica as migrações Alembic e inicia um `SimulationEngine` para `incidentzero-alpha`. Existe um motor por processo. Aumentar a quantidade de processos contra o mesmo SQLite criaria vários relógios sobre o mesmo estado.
2. **Controle.** O navegador guarda preferências, idioma e identificação do jogador. React 18, TypeScript, Tailwind e Zustand coordenam título, tutorial, escritório isométrico, mapa, plantão, construção, incidentes, sala de crise e carreira. Comandos REST alteram o motor. O WebSocket envia o quadro `TICK_BROADCAST` ao conectar e a cada tick. O middleware também publica alterações aceitas na pausa, antes do início da resposta HTTP. Ofertas CAB e conquistas usam mensagens adicionais.
3. **Relógio e risco.** Um tick equivale a uma hora simulada. Em 1×, o intervalo nominal é um segundo. O dia tem 24 ticks, começa às 8h e o ciclo mensal dura 720. Autenticação, pagamentos, gateway, busca e notificações formam o grafo. A disponibilidade depende de estado, peso, latência, erros e tráfego. Dependências, dívida técnica, reputação, dificuldade, equipamentos e roteiro alteram o risco. O servidor aplica a média móvel de até 720 amostras. A meta de 99,90% define o orçamento de erro. Um SLA inferior a 99% após a carência de 24 ticks gera sanção. A operação pode se recuperar.
4. **Resposta.** O jogador reconhece incidentes, examina logs sintéticos, escolhe um diagnóstico, comunica andamento e aplica ações. Há quatro runbooks, seis melhorias, quatro tipos de infraestrutura e quatro competências de equipe. No modo livre e em cenários personalizados, o limiar de resolução completa é 0,70. Nos seis desafios registrados, ações permitidas recebem eficácia integral. O congelamento admite exceção de remediação para incidente aberto. Os campos legados `mtta_seconds` e `mttr_seconds` avançam em ticks.
5. **Desfecho.** Falência tem precedência, seguida do veredito do cenário ou da vitória mensal no modo livre com SLA de ao menos 99%. O catálogo contém Black Friday (48 ticks), Chaos Engineering (40), Ransomware (60), DDoS (52), Deployment Rollback (40) e Third Party (45). O editor usa um caminho próprio. O servidor consolida resultados, doze conquistas possíveis, prestígio e cosméticos. Os registros de carreira sobrevivem ao reset comum.
6. **Evidências.** O estado em memória alimenta a interface. O SQLite guarda sessão, entidades e eventos. Um reset explícito pode manter um resumo com SHA-256 e excluir os detalhes. Relatórios Markdown, entrevistas e vereditos usam arquivos locais. O PDF é gerado em memória. O auditor por regras funciona sem chave. Com a integração configurada, o servidor encaminha dossiê e conversa ao provedor e limita o ajuste financeiro.

### Dimensões e pontos fortes

| Área | Inventário da revisão |
|---|---|
| Repositório | 512 arquivos versionados, 33 documentos Markdown próprios disponíveis, 26 imagens em dois idiomas |
| Backend | 76 arquivos Python em `backend/app`, 7.816 linhas. Doze arquivos Python em `backend/tests`, incluindo o inicializador |
| Contratos | 39 operações REST em 14 roteadores, sendo 19 GET, 19 POST e um DELETE, mais `/ws/telemetry` |
| Dados | 13 tabelas declaradas pela aplicação, nove revisões Alembic, revisão final `e6f7a8b9c0d1` e 38 tipos de eventos documentados encontrados no código |
| Interface | 306 arquivos TS, TSX e CSS em `frontend/src`, 41.346 linhas incluindo testes. Três idiomas, oito arquivos de especificações Playwright e um auxiliar |
| Concentração | `simulator.py` tem 2.629 linhas, `api/v1/audits.py` tem 976 e `useGameStore.ts` tem 915. Mudanças de persistência atravessam lógica de jogo, transporte e armazenamento |

A separação das fórmulas, o uso de migrações e o vínculo de eventos por ID de incidente facilitam testes e diagnóstico. A triagem é corrigida no servidor. Os limites de crédito e multa, a rejeição de valores não finitos e o controle de reaplicação ficam no backend. O pacote do frontend separa React e traduções. O service worker mantém recursos da interface em cache e o jogo depende do backend ativo.

## O que foi executado

Usei uma cópia temporária dos 512 arquivos rastreados, dependências já instaladas, dados sintéticos, bancos SQLite separados e chaves de IA desativadas. Não carreguei os arquivos locais de ambiente, o banco do jogador ou as conversas na cópia. No Playwright ajustei somente o caminho do Python da cópia e o host do Vite para localhost. Ativei `CI=1`, portas exclusivas e banco separado. As capturas foram gravadas na cópia. A versão local do Node foi 22.15.0, enquanto a CI e `.nvmrc` indicam 20. Python 3.12.5.

| Verificação | Resultado observado |
|---|---|
| `pip check`, Ruff, ESLint | Aprovados. O script anexo também passou no Ruff |
| `pytest tests -q --cov=app` | 127 de 127 em 38,23 s. Cobertura de 77%, com 754 de 3.344 instruções sem execução |
| Cobertura backend por área | Fórmulas 95%, motor 82%, API de auditoria 55%, cenários 43% e carreira 26% |
| `npm run build` | TypeScript e Vite concluídos. Pacote principal 452,34 kB, 136,09 kB gzip. PWA gerou 37 entradas de pré-cache, 988,18 KiB |
| Vitest com cobertura | Primeiro ciclo executado teve 477 de 478. A tradução da loja em `HallOfFameModal.test.tsx` excedeu 5 s. Com `--maxWorkers=4 --minWorkers=1` e o mesmo prazo, 478 de 478 passaram em 63 arquivos. Linhas 60,79%, funções 50,33%, ramos 82,35% |
| Playwright Chromium | 19 de 20 passaram em 6,4 minutos. Caminhada falhou também na repetição da CI. No ensaio separado, os três personagens mudaram de posição. Ver M11 |
| Compose | `docker compose --env-file .env.example config --quiet` retornou 0. Validação de configuração, sem construir imagens ou iniciar contêineres |
| Ensaios adicionais | Banco sentinela, ordem forçada de gravação, restauração, reinício, duas identidades locais, WebSocket simulado, cenários, entrevista, saldo e exportação. O PDF respondeu 200 com cabeçalho `%PDF-` |

O sandbox bloqueou a leitura de diretórios pelo esbuild nas primeiras tentativas. Build, Vitest e Playwright foram executados com autorização fora do sandbox, na mesma cópia temporária. O timeout de tradução não se repetiu com menor paralelismo. Não atribuo sua causa a uma regressão de produto sem nova reprodução.

### Como conferir as observações

Na raiz, com as dependências do backend já instaladas, execute em processo novo.

```powershell
backend\.venv\Scripts\python.exe -B audits/2026-12-12/verificar_original.py
```

O script usa um diretório temporário próprio, migra o SQLite descartável e usa o cliente da aplicação em processo. As 22 saídas de referência estão em [observacoes.jsonl](observacoes.jsonl). Elas incluem cenários controlados que chamam métodos internos. O código de saída zero indica que o ensaio terminou, mesmo quando a observação revela falha. O teste sentinela com pytest e a medição adicional em Chromium foram feitos separadamente. **Até corrigir A01, evite executar suítes avulsas ou E2E no ambiente com a partida que deseja preservar.**

## Prioridade alta

Os caminhos iniciados por `engine/`, `api/` ou `models/` nesta seção e nas seguintes pertencem a `backend/app/`. Os caminhos iniciados por `src/` pertencem a `frontend/`. Cada referência de linha corresponde à revisão do cabeçalho.

### A01 · Um teste aprovado pode apagar a partida local

**Reproduzido.** Em uma cópia com `DATABASE_URL` apontando para um SQLite sentinela, criei `incidentzero-alpha` no tick 37. O teste `test_injection_at_tick_zero_fires_once_at_run_start` passou sozinho. A mesma sessão ficou no tick zero. `backend/tests/test_custom_scenario_injections.py:10–11` importa o motor antes do isolamento. `test_engine_features.py:25–66` preserva a URL herdada e exclui a sessão. A suíte integral costuma iniciar por `test_api_smoke.py:9–12`, que troca a URL. A proteção depende da ordem.

**Mesmo risco em E2E, por leitura.** `frontend/playwright.config.ts:45–62` permite reutilizar servidores locais e não define um banco exclusivo. `frontend/e2e/helpers.ts:8–26` envia reset e `capture-screenshots.spec.ts:6–46` grava nas imagens versionadas. Portas distintas não isolam um caminho de SQLite compartilhado.

**Correção e aceite.** Inicializar o banco efêmero antes de importar a aplicação, validar o destino efetivo do ORM, usar servidores exclusivos em E2E e tornar a atualização da galeria optativa. Rodar em ordem aleatória, por módulo e com uma URL sentinela herdada. A partida e os arquivos originais devem permanecer idênticos.

### A02 · A troca de partida perde eventos e subconta incidentes

**Reproduzido.** `engine/simulator.py:1273–1346` dispara `on_start` antes de `_persist_bootstrap` apagar o registro anterior em cascata (816–828). `DEPLOYMENT_REGRESSION_DETECTED` apareceu uma vez na memória e nenhuma no SQLite. DDoS, Ransomware e Third Party usam a mesma ordem. Ao reabrir no tick zero, um incidente persistido desapareceu. Ao reabrir depois da vitória, dois eventos da sessão viraram zero sem novo arquivo de resumo (226–227, 318–319). No reset explícito, um incidente já resolvido gerou resumo com um `INCIDENT_RAISED` e contagem zero. A contagem usa apenas os abertos (832–880).

**Correção e aceite.** Separar identificador de partida e de sessão. Encerrar e arquivar a anterior em transação, contar todas as ocorrências no banco, criar a próxima e só então iniciar o roteiro. Testar abertura, tick zero com ação, vitória, falência, reinício e dois resets. Cada evento inicial deve aparecer uma vez na partida correta.

### A03 · Incidente em quarentena desaparece na próxima reinicialização manual

**Reproduzido.** Com versão de snapshot incompatível, a primeira abertura preservou uma ocorrência. Depois de um novo reset, a contagem pelo mesmo ID passou de um para zero. `engine/simulator.py:631–639` muda o ID de sessão e recria serviços com os mesmos IDs. A associação `models/service.py:23–24` tem exclusão em cascata por serviço e `models/incident.py:13` usa a chave simples. O vínculo permite alcançar registros da partida isolada.

**Correção e aceite.** Identificar o serviço por partida ou copiar todos os dados isolados para um arquivo histórico independente. Verificar a integridade dos vínculos após duas novas partidas e um reinício. Preservar também o motivo da incompatibilidade.

### A04 · Uma gravação antiga pode desfazer um comando confirmado

**Ordem forçada.** Materializei um snapshot, reconheci um incidente e só então gravei a cópia anterior. A linha mudou de `acknowledged` para `active`, mas o evento de reconhecimento continuou presente. `engine/simulator.py:884–916,1348–1361` captura dados antes de o trabalhador obter o bloqueio. O bloqueio serializa gravações, sem garantir sua ordem lógica. O ensaio demonstra o efeito da sequência e não mede a frequência sob carga.

Contratação, compra, instalação e decisão CAB também usam confirmações separadas para entidade, evento ou saldo (1452–1460, 1856–1907, 1953–1962, 2479–2488, 2516–2524). Uma interrupção entre essas etapas pode dividir a operação.

**Correção e aceite.** Adotar número de revisão crescente por partida e rejeitar gravações obsoletas, ou usar um único escritor ordenado. Confirmar entidade, saldo e evento na mesma transação e recuperar a memória em caso de falha. Atrasar deliberadamente uma gravação antes de ACK e reset e simular falha no meio de uma compra.

### A05 · A saída de um cliente pode interromper os ticks

**Reproduzido com cliente em memória.** A desconexão durante `send_text` produziu `Set changed size during iteration`. `engine/simulator.py:1157–1170` itera o conjunto ativo durante um `await`. O ciclo em 1348–1365 trata apenas cancelamento. Uma exceção propagada pode encerrar a tarefa mantendo `is_running` verdadeiro e impedir uma retomada simples. `api/v1/sessions.py:41–51` continua respondendo online. `docker-compose.yml:22–23` verifica acesso HTTP.

**Correção e aceite.** Percorrer uma cópia dos assinantes, limitar espera por cliente e supervisionar a tarefa. Distinguir pausa, conclusão normal e falha do relógio. Verificar que um cliente lento ou desconectado não interrompe o segundo e que uma falha de gravação aparece no indicador de saúde.

### A06 · Abrir LiveOps pode trocar o dono da carreira

**Reproduzido.** O motor usava `perfil-a`. Após o socket de `perfil-b` conectar e sair, o dono continuou `perfil-b`. `src/components/live-ops/LiveOpsView.tsx:16` usa o mesmo hook do jogador. `src/services/api.ts:26` inclui o ID do navegador. `api/v1/ws.py:10–14` altera o jogador global e recarrega o inventário. O motor usa esse valor para resultados, conquistas e cosméticos (1059, 1118, 1135). `SECURITY.md` reconhece a sessão compartilhada. O efeito ocorre no uso comum do painel declarado somente leitura.

**Correção e aceite.** Vincular e persistir o dono no início da partida. A assinatura de telemetria deve ser livre de efeitos sobre carreira. Testar dois perfis de navegador, reconexão e encerramento, conferindo a atribuição dos três tipos de registro.

### A07 · O pós-incidente omite a redução de tráfego

**Reproduzido.** Com o jogo pausado e um único incidente de tutorial, a redução de tráfego custou US$ 600 e o rollback US$ 1.800. O saldo caiu US$ 2.400. O Markdown totalizou US$ 1.800. `engine/simulator.py:2041–2052` identifica o incidente em `TRAFFIC_THROTTLED`. `api/v1/audits.py:60–66,195–235` soma apenas runbooks nessa categoria. PDF e entrevista compartilham essa apuração. A geração de PDF teve êxito, mas o valor impresso no PDF não foi extraído de forma independente.

**Correção e aceite.** Incluir o evento pelo ID exato e distinguir contenção de resolução. Conferir total e cronologia em Markdown, PDF e contexto da entrevista. Cobrir duas reduções na mesma ocorrência, duas ocorrências no mesmo serviço, multas, crédito e arredondamento.

### A08 · O auditor offline julga a saudação no lugar da defesa

**Reproduzido.** Com MTTA 7 e uma pergunta, a sequência “Oi”, pergunta, defesa fundamentada resultou em `NON_COMPLIANT`. Ao trocar saudação e defesa, o resultado mudou para `JUSTIFIED`. `engine/offline_auditor.py:99–118` avalia as primeiras mensagens do jogador e deixa de fora a última resposta. O resultado pode alterar a multa ou o crédito simulado.

**Correção e aceite.** Parear cada pergunta com a resposta seguinte. Separar a abertura do conjunto avaliado. Cobrir zero, uma e duas perguntas, defesa parcial e recarga do histórico.

### A09 · A operação sem incidentes fica sem caixa antes do ciclo mensal

**Cálculo com as constantes do jogo.** No modo livre, o menor custo passivo é US$ 650 por tick. São US$ 468.000 em 720 ticks. Adotei uma partida contínua com reputação inicial 50, sem incidentes, créditos de entrevista, gastos opcionais ou aumento de custo por baixa satisfação. Admiti sempre a oferta mais favorável do CAB e decisão imediata a cada 40 ticks. O encerramento é avaliado antes do CAB, logo há até 17 decisões antes do tick 720.

Para cada reputação possível, o cálculo mantém o maior caixa alcançável, usando todas as escolhas elegíveis de `engine/dilemmas.py`. Com 17 oportunidades, o limite otimista de receita do CAB é US$ 213.000. O percurso pode incluir 14 decisões de US$ 12.000 e três de US$ 15.000. A cada tick a falência é verificada antes da próxima oportunidade de receita.

| Dificuldade | Caixa inicial | Sem receitas, caixa esgotado no tick | Melhor resultado com CAB nessas condições |
|---|---:|---:|---|
| Intern | US$ 320.000 | 493 | US$ 65.000 no tick 720 |
| Standard | US$ 250.000 | 385 | Falência no tick 713 |
| Chaos | US$ 180.000 | 277 | Falência no tick 508 |

Fontes locais em `engine/formulas.py:90–94,116–117,324–328` e `engine/simulator.py:33–38,87,1377–1404,1688–1699,1743–1747,1907–1910`. Esse resultado mostra um problema de incentivo. Não prova que toda partida seja impossível. Incidentes podem gerar créditos de entrevista ou mudar a reputação, e as decisões do CAB são aleatórias.

**Correção e aceite.** Definir a expectativa de sobrevivência de uma operação saudável por dificuldade. Avaliar receita recorrente, custo base ou duração da meta. Rodar sementes fixas com e sem incidentes e medir vitórias, mediana do tick de quebra e margem final, sem exigir créditos por incidente para sustentar um serviço estável.

## Prioridade média

### M01 · Restaurar uma partida pode alterar saúde e benefícios pagos

**Reproduzido.** Na abertura de Deployment, Auth e Search estavam degradados. Após persistir no tick 1 e reconstruir o motor, ambos voltaram saudáveis. Em outro ensaio, o efeito de redução de tráfego que valeria até o tick 7 desapareceu ao reabrir no tick 3 e a repetição foi aceita. `engine/simulator.py:410–471,751–776,2036–2052` deduz a saúde a partir de incidentes abertos e não guarda a validade do efeito. O README em inglês já declara a volatilidade do intervalo de reutilização, do feed e do estágio da comunicação.

**Aceite.** Conservar a saúde observada, a recuperação parcial, o efeito pago, os prazos e o estágio publicado. Comparar os estados antes da parada, na retomada e depois de mais um tick, inclusive em pausa.

### M02 · Uma oferta do CAB pode expirar sem aparecer na reconexão

**Reproduzido.** Após criar a oferta e esvaziar a fila sem clientes, o motor mantinha o dilema. O estado inicial não continha o objeto de decisão com opções e prazo. A referência no histórico de eventos é insuficiente. Ver `engine/simulator.py:1146–1184,1200–1244,1811–1835` e `src/hooks/useSimulationSocket.ts:64–73`. A próxima oferta também é sorteada em tempo absoluto no construtor e não consta nos campos de sessão (179–181, 710–735).

**Aceite.** Enviar oferta vigente e vencimento no snapshot, reconciliar por ID, guardar a próxima data e testar entrada antes e depois da expiração. O jogador não deve ganhar prazo adicional nem perder uma opção ainda válida.

### M03 · Prestígio e conquistas confundem saldo, ganho e duração

**Reproduzido.** Duas vitórias personalizadas de dez ticks deixaram o saldo em 150 após cada partida. Os dois registros gravaram ganho 150, embora o segundo ganho fosse zero. A primeira vitória liberou a conquista de ciclo mensal. `engine/simulator.py:1016–1034,1070` grava o saldo líquido em `prestige_earned`. `src/utils/careerProgress.ts:44–47` interpreta como ganho. `engine/scenarios/ransomware_infiltration.py:33–36` soma esses valores para desbloqueio, enquanto `api/v1/career.py:211–216` soma conquistas distintas. `engine/achievements.py:26–27` aceita qualquer vitória. A conquista de plantão usa `tick % 24` em `simulator.py:562–565,2135–2137`, ignorando o início às 8h de `formulas.py:194–203`.

**Aceite.** Usar ganho da partida, saldo disponível e prestígio vitalício como grandezas distintas. Vincular a conquista mensal ao ciclo correto e o turno à hora simulada. Testar repetição, cosmético, janela noturna e migração de registros legados sem inventar ganhos históricos.

### M04 · Reiniciar o modo personalizado retorna 422

**Reproduzido pela API e rastreado na interface.** A carga própria retornou 200. Reenviar `custom` a `/api/session/reset` retornou 422. `src/components/modals/PauseMenuModal.tsx:68–70` e `PostMatchDebriefModal.tsx:87,209,615` usam `src/utils/launchFlow.ts:84–87`. O ID não integra o catálogo aceito em `api/v1/sessions.py:29–38`. A rota própria está em `api/v1/scenarios.py:92–98`.

**Aceite.** Reaplicar a configuração validada pela rota própria ou oferecer reinício da configuração armazenada pelo servidor. Cobrir o menu de pausa, o debrief e a recarga, preservando eventos agendados e condições iniciais.

### M05 · Deployment apresenta metas que não permanecem concluídas

**Reprodução parcial e leitura.** A abertura degradou dois serviços com zero incidentes para triar. `engine/scenarios/deployment_rollback.py:60–77,89–108,120–169` procura triagens só entre ocorrências ativas, removidas após resolução em `simulator.py:2422`. O objetivo de recuperação exige tempo menor ou igual a 38, portanto não aparece completo ao registrar o resultado no tick 40. A especificação diferencia metas ao vivo e vitória, o que explica o veredito separado.

**Aceite.** Criar ocorrências diagnosticáveis ou ajustar a instrução do desafio. Guardar o primeiro tick de triagem e recuperação por serviço. Resolver ambos antes do prazo, reiniciar e conferir o debrief final.

### M06 · A contenção do cenário de Ransomware não impede a propagação simulada

**Reproduzido.** O jogo confirmou o isolamento do serviço de notificações. Na primeira atualização de propagação, o gateway também apareceu afetado. `engine/scenarios/ransomware_infiltration.py:86–97` verifica o destino e percorre inclusive as origens isoladas. A especificação de cenários, linha 155, limita a propagação às origens ainda não isoladas. O mesmo trecho pode substituir o estado indisponível por degradado antes da avaliação final.

**Aceite.** Respeitar a contenção já aplicada e preservar a gravidade registrada. Comparar os objetivos com e sem isolamento antecipado e após retomada.

### M07 · O limite de quatro alertas pode chegar a cinco

**Sorteio forçado.** Ao fazer todas as verificações de falha sortearem um resultado positivo, o motor abriu cinco incidentes. `engine/simulator.py:1560–1567,1611–1616,1664–1674` testa o limite antes do laço e não o reaplica ao materializar pré-alertas. O ensaio não estima probabilidade de ocorrência.

**Aceite.** Validar capacidade por inclusão. Testar três ocorrências existentes e duas novas no mesmo tick, inclusive com pré-alertas. Documentar separadamente eventuais exceções de roteiro.

### M08 · Telemetria e custos da tela podem induzir escolhas erradas

**Leitura.** `src/components/modals/IncidentDetailModal.tsx:180–189` cria seis pontos sintéticos multiplicando a latência atual antes de mostrar a leitura real. `src/store/useGameStore.ts:673–692` acrescenta amostras da partida nova ao histórico anterior. `src/utils/incidentImpact.ts:8–15` calcula o prazo com 12 ticks fixos. APM e especialista qualificado podem adiar a primeira multa para o tick 15. `src/utils/incidentSurcharge.ts:14–17` estima a taxa sem todos os fatores de plantão, tráfego e contenção usados em `engine/simulator.py:1472–1479,1504–1513`. O valor acumulado recebido do servidor é separado dessa estimativa.

**Aceite.** Enviar taxa efetiva e prazo no estado. Traçar somente amostras coletadas, por serviço e partida, uma por tick. Mostrar ausência de série quando houver um ponto. Conferir valores em pico, madrugada e com redução ativa.

### M09 · O painel pode conservar ações de um incidente já resolvido

**Leitura.** `src/components/modals/IncidentDetailModal.tsx:55–61,85–98,289–315` volta a usar a cópia inicial quando o ID desaparece dos ativos. A mitigação usa o ID do serviço em `src/hooks/useMitigations.ts:65,116`. Se uma nova ocorrência atingir o mesmo serviço, o painel antigo pode passar a agir sobre ela.

**Aceite.** Fechar ou tornar histórico o painel após a resolução e validar o ID da ocorrência quando o comando partir de um incidente. Manter o uso legítimo de ações por serviço em cenários sem ocorrência. Testar duas ocorrências sucessivas com a janela ainda aberta.

### M10 · O caminho de entrevista externa pode cair no auditor offline por incompatibilidade

**Leitura de contrato.** `api/v1/audits.py:642–656,865–875,893–895` encaminha os papéis internos `player` e `auditor` no corpo de Chat Completions. A [referência oficial de criação de conversa](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) define `user` e `assistant` para esses turnos. Um provedor estrito pode rejeitá-los e o tratamento de erro HTTP responde com regras offline. Não houve chamada a provedor real.

O mesmo fluxo lê a conversa antes de aguardar a resposta e regrava o arquivo completo depois. Dois turnos concorrentes podem sobrescrever um ao outro. `audits.py:937–958` grava o evento de entrevista com tick zero, diretamente no banco. A interface consulta a lista em memória (136–139). O tick fixo está documentado, mas limita a cronologia. As rotas de entrevista e aplicação consultam o incidente sem exigir resolução (636–642, 762–779).

**Aceite.** Converter papéis no adaptador, validar dois turnos com transporte simulado, testar erro HTTP e tornar explícito o motivo do modo offline. Serializar turnos por incidente, registrar a referência temporal e impedir ajustes prematuros se a regra for pós-resolução. Conciliar o evento com a memória e o arquivo.

### M11 · A suíte de navegador falha apesar da caminhada visível

**Reproduzido no Chromium.** `frontend/e2e/wandering-employee-moves.spec.ts:18–24` aguarda classes `animate-walk-cycle-left` ou `animate-walk-cycle-right` durante 12 segundos. Nenhuma surgiu nas duas tentativas. `src/components/office/OfficeWorker.tsx:427–445` usa transformação do grupo SVG e `data-gait`.

Em uma especificação temporária separada, abri o escritório com o mesmo estado inicial e amostrei os mesmos três elementos com transição de 1,8 s a cada 250 ms, 40 vezes. Os três mudaram sua transformação calculada, houve estados `still` e `walk` e as classes antigas permaneceram ausentes. A janela real foi 1280 × 720. Em `frontend/playwright.config.ts:33–41` o perfil Desktop Chrome sobrepõe a janela geral de 1600 × 1000. Casos com tamanho explicitamente ajustado, como as capturas, usam o tamanho pedido.

**Aceite.** Medir a posição do mesmo personagem antes e depois da patrulha. Verificar movimento reduzido separadamente. Aplicar a dimensão desejada depois do perfil do dispositivo. Exigir os vinte casos originais aprovados em execução limpa.

### M12 · Um erro transitório de migração pode induzir exclusão do banco

**Leitura.** `backend/app/main.py:19–35` atribui qualquer `OperationalError` ao formato legado e orienta apagar o SQLite. Falta de acesso ou bloqueio também podem chegar a esse tratamento. O guia em português, linha 223, oferece pouca orientação de recuperação. O banco contém carreira, inventário e históricos.

**Aceite.** Distinguir o diagnóstico de schema legado dos erros de acesso, armazenamento e bloqueio. Preservar os dados por padrão. Ensaiar cópia consistente com o servidor parado, incluindo dados do volume e arquivos de auditoria, e restauração em local separado. Verificar revisão Alembic, contagem de partidas, eventos e geração de dossiê antes de substituir qualquer instância.

### M13 · Os endereços padrão excedem o uso local declarado

**Limite conhecido e revisão de configuração.** `SECURITY.md:12–43` documenta comandos sem autenticação, CORS amplo, WebSocket compartilhado, identificação por navegador, arquivos locais em texto simples e limite específico para entrevistas. `start.ps1:34`, `start.sh:37`, `frontend/vite.config.ts:57–60` e as publicações de portas em `docker-compose.yml:9–10,39–40` não restringem a escuta à interface local. A acessibilidade real depende do ambiente de rede e não foi testada.

**Aceite.** Para o perfil de demonstração, usar loopback por padrão e exigir opção explícita para acesso de rede. Definir origens permitidas. Se houver expansão para múltiplos jogadores, separar identidade, autorização, sessões e cotas antes da publicação. Documentar a retenção de relatórios e transcrições e a saída de dados para o provedor opcional.

### M14 · Preferências visuais não alcançam todos os diálogos

**Leitura.** `src/App.tsx:118–119` aplica contraste e paleta acessível em um contêiner. `src/components/common/Modal.tsx:122,150` monta diálogos no corpo do documento, fora da árvore abrangida pelos seletores de `src/index.css:237–283`. Componentes no portal podem perder os ajustes baseados nesses seletores.

**Aceite.** Colocar os atributos em um ancestral compartilhado ou propagá-los ao portal. Conferir estilos calculados, texto e indicadores de estado em diálogos de incidente e carreira com cada opção ligada e desligada. Incluir navegação por teclado e ampliação de 200%.

## Prioridade baixa

| ID | Evidência e consequência | Correção e confirmação |
|---|---|---|
| B01 · Inicialização e empacotamento | Git registra `start.sh` como 100644. `Makefile:25` e os guias usam execução direta. O Dockerfile do backend cria `/app/audits` sem incluir o modelo externo. O Compose fornece o modelo por montagem. | Fixar o modo executável ou usar `bash start.sh`. Empacotar o modelo ou declarar o volume obrigatório. Testar clone POSIX e geração do relatório na imagem isolada. |
| B02 · Reprodutibilidade e CI | `backend/requirements.txt:1–14` usa limites mínimos e inclui ferramentas de teste na imagem. `frontend/Dockerfile:18` instala `serve` sem versão. `.github/workflows/ci.yml` mede cobertura sem impor um mínimo e testa o servidor de desenvolvimento. | Fixar resoluções de produção, separar ferramentas de teste, executar instalação limpa na versão da CI, definir limites a partir da linha de base e incluir um teste do pacote compilado e da atualização PWA. |
| B03 · Histórico e comparação | `src/components/modals/HallOfFameModal.tsx:115–117,191–197` troca data global por dias e mostra somente três desafios no filtro. `api/v1/career.py:225–230` repete o subconjunto. `PostMatchDebriefModal.tsx:177–180` soma um dia ao contador e busca dois eventos ausentes do catálogo como alternativa ao registro. | Gerar filtros pelo catálogo, distinguir dia atual de dias completos, usar eventos reais e testar registros de todos os modos, inclusive custom, com duração idêntica e datas diferentes. |
| B04 · Documentação e galeria | Migrações, retomada, 503 da entrevista, toque, ícones e contagens de teste estão descritos de formas diferentes. `.env.example:24–27` ainda prevê 503 sem chave. As capturas de contenção e debrief não exibem todas as informações anunciadas. | Atualizar as duas línguas e as especificações na mesma mudança. Gerar contagens a partir dos artefatos e verificar as telas pelo conteúdo visível. Ver [inventário](DOCUMENTOS.md). |

## Critérios de aceite registrados em 12/12/2026

Esta tabela preserva os critérios do parecer inicial. A [revalidação](VALIDACAO.md) registra os resultados das correções.

| Ordem | Frente sugerida | Critério para avançar |
|---|---|---|
| 1 | Engenharia de testes e operação, A01, M12 e M13 | Banco sentinela e imagens originais intactos após suíte completa, execução avulsa e E2E. Cópia de segurança restaurada em instância separada. |
| 2 | Persistência e tempo real, A02–A06, M01 e M02 | Cada comando confirmado continua válido ao reabrir. Histórico, proprietário, estado do serviço e decisão CAB preservados. Transmissão continua após saída de cliente. |
| 3 | Auditoria e carreira, A07–A08, M03, M10 e B03 | Saldo reconciliado com relatórios, defesa julgada pelo turno certo e ganho de prestígio sem repetição. |
| 4 | Design do jogo e motor, A09 e M04–M07 | Regra de sobrevivência definida e medida por dificuldade. Objetivos, reinício personalizado e contenção cobertos por testes de partida inteira. |
| 5 | Interface, entrega e documentação, M08, M09, M11, M14 e B01, B02, B04 | Série histórica real, painel coerente, preferências em diálogos, 20 de 20 E2E, instalação limpa e guias reconciliados. |

### Próximas verificações de manutenção

- Desacoplar em etapas a gravação da partida, a transmissão e o cálculo de domínio. Começar pelos limites transacionais já cobertos pelos ensaios. Medir tempo de tick, atraso de persistência e último tick bem-sucedido antes de decidir por outra arquitetura.
- Testar um profissional de plantão quando o primeiro contratado para o serviço está descansando. `engine/simulator.py:1914–1916` seleciona a primeira correspondência. Conferir XP após uma ação pausada que sobe o nível, já que a gravação do profissional espera o próximo snapshot (1999–2012).
- Confirmar se os bloqueios de cenário são regra obrigatória ou apenas orientação ao jogador. `api/v1/scenarios.py:30–33` calcula disponibilidade. `api/v1/sessions.py:29–38,121–131` valida existência e inicia o cenário. Alinhar catálogo, criação e reinício com a decisão de produto.
- Avaliar identificadores históricos únicos por partida para arquivos externos. `engine/event_generator.py:50–52` usa seis dígitos hexadecimais por incidente e `api/v1/audits.py:458–463,909–927` organiza arquivos pelo ID. Nenhuma colisão foi observada nesta execução.

### Limites do parecer

O escopo é uma auditoria técnica do código local e dos contratos do simulador. Não constitui certificação de controles de uma empresa. A análise de segurança foi defensiva, restrita à configuração e aos limites de uso declarados. Não foram feitos testes de intrusão, pesquisa de vulnerabilidades de dependências, ensaio de carga prolongada, restauração de dados reais, validação com provedor de IA, execução da CI remota, Docker em funcionamento, Safari, Firefox, dispositivos físicos, medição formal de FPS, escuta de áudio ou avaliação integral com tecnologia assistiva.

Os quatro arquivos desta pasta documentam a revisão e permitem conferir os ensaios. O código do produto, suas suítes originais, as imagens versionadas e o banco do usuário foram preservados.
