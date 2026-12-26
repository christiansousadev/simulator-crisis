# Inventário documental do IncidentZero

[Voltar ao parecer](README.md) · Revisão `f66610a` · 12 de dezembro de 2026

A base anterior à auditoria contém **33 documentos Markdown próprios** com 5.874 linhas e 534.426 bytes. São 32 versionados e um relatório de execução local. Foram lidos também os 26 PNGs de `docs/screenshots` e conferido o marcador vazio `audits/reports/.gitkeep`. Não havia outro formato em `audits` ou `docs`. Os 44 destinos locais em sintaxe de link Markdown simples consultados existiam. O teste não verifica âncoras, tags HTML ou disponibilidade externa.

Arquivos de bibliotecas instaladas, ambientes, caches e saídas de compilação não constituem requisitos do produto. A varredura adicional leu os arquivos Markdown de dependências acessíveis em `node_modules` e `.venv` apenas para inventário. O cache local do pytest estava com acesso restrito e não há Markdown versionado nesse cache. Os arquivos produzidos por esta auditoria ficam fora das contagens.

## Revisão após as implementações

Os dois guias do jogo, a arquitetura, a política de segurança, o histórico de mudanças e os 23 documentos históricos em `audits/docs`, `audits/specs` e `audits/reports` receberam atualizações. O modelo do relatório preserva os campos usados pelo gerador. A imagem do servidor o inclui. Em 12/12, a galeria reunia 32 capturas em 16 pares. [Abrir a galeria](../../docs/screenshots/README.md) · [Conferir os resultados](VALIDACAO.md).

A leitura cruzada e as observações visuais abaixo correspondem à versão inicial. Os caminhos de imagens apontam para a galeria regenerada. A versão histórica das imagens está no Git em `f66610a`.

## Leitura cruzada

As numerações repetidas distinguem especificações centrais, implementações e funcionalidades comerciais. As referências de linhas apontam para os documentos vinculados, salvo indicação do arquivo do código.

### Repositório e contribuição

| Documento | Conteúdo verificado e observações |
|---|---|
| [bug report.md](../../.github/ISSUE_TEMPLATE/bug_report.md) | Registro de defeitos. O modelo pede passos, ambiente, modo e dificuldade. Acrescentar tick inicial e final, versão do schema e indicação de retomada. |
| [feature request.md](../../.github/ISSUE_TEMPLATE/feature_request.md) | Proposta de mecânica. Relacionar requisito, modelo de dados, condição de vitória e teste de regressão. |
| [PULL REQUEST TEMPLATE.md](../../.github/PULL_REQUEST_TEMPLATE.md) | Revisão de mudanças. O checklist cobre documentação e suítes. Incluir isolamento do banco e verificação de migração com dados. |
| [ARCHITECTURE.md](../../ARCHITECTURE.md) | Mapa da plataforma. Condiz com o ciclo de 24 e 720 ticks. Linhas 63 e 172 ainda citam a revisão de merge como final e resposta 503 para a entrevista. |
| [CHANGELOG.md](../../CHANGELOG.md) | Cronologia das animações, governança e UX. Mudanças continuam em Unreleased. O número 1.0.0 dos pacotes, sozinho, não identifica esta revisão. |
| [README.md](../../README.md) | Guia inglês. Linha 149 promete retomada sem perdas. A linha 326 já ressalva o intervalo entre reduções de tráfego, o feed e a fase de comunicação. |
| [README.pt-BR.md](../../README.pt-BR.md) | Guia em português. As 39 rotas conferem. Linhas 149 e 325 omitem as exceções do guia inglês e a diferença entre retomar e reiniciar. Rever a remoção sugerida na linha 223. |
| [SECURITY.md](../../SECURITY.md) | Delimita uma demonstração com uma sessão compartilhada. A troca de jogador pelo WebSocket é reconhecida. O custo funcional dessa escolha ainda afeta o observador. |

### Controles e funcionamento

| Documento | Conteúdo verificado e observações |
|---|---|
| [01 SYSTEM ARCHITECTURE AND DATA FLOW.md](../../audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md) | Arquitetura detalhada. As linhas 42 e 58 param em fef99a15e754. A linha 377 ainda descreve um reset sem registro. O reset explícito já gera resumo, sujeito às falhas de ordem verificadas. |
| [02 MATHEMATICAL ENGINE AND SLA SPECIFICATION.md](../../audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md) | Fórmulas de disponibilidade, economia, risco, fadiga e comunicação. Comparar a elegibilidade da linha 164 com cinco incidentes simultâneos induzidos. O intervalo volátil do throttle está declarado na linha 380. |
| [03 GOVERNANCE AND COMPLIANCE CONTROLS.md](../../audits/docs/03_GOVERNANCE_AND_COMPLIANCE_CONTROLS.md) | Controles. A sincronia estrita afirmada na linha 58 falha no início de cenários e em entrevistas. A retenção descrita nas linhas 97–101 não cobre o segundo reset após quarentena. |
| [04 RUNBOOK CATALOG AND MITIGATION MATRIX.md](../../audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md) | Catálogo de ações e matriz de compatibilidade. Há exceções de cenário à regra de 0,70. Conciliar a redução de tráfego da seção 5 com os custos do dossiê. |
| [05 POST MORTEM STANDARD OPERATING PROCEDURE.md](../../audits/docs/05_POST_MORTEM_STANDARD_OPERATING_PROCEDURE.md) | Procedimento de retrospectiva. Os fatos e o contexto concorrente são separados. A seleção por ID de incidente é útil, mas a lista de eventos do dossiê perde o gasto com redução de tráfego. |

### Evidências das 16 especificações examinadas em 12/12

A revisão `f66610a` do Git preserva os dez documentos do jogo clássico e os seis de funcionalidades comerciais. A tabela resume os achados daquela revisão. A [revalidação](VALIDACAO.md) registra as correções posteriores. A [galeria](../../docs/screenshots/README.md) mostra as modalidades atuais e a [auditoria dos menus](../reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md) registra as verificações mais recentes.

| Tema na revisão original | Observação de 12/12 |
|---|---|
| 01 · Melhorias do escritório | As seis melhorias dependiam do caixa e dos pré-requisitos. A interrupção entre registro e cobrança exigia um teste específico. |
| 02 · Orçamento de erros e CAB | A auditoria distinguiu o agendamento das mudanças, o prazo da oferta e sua entrega após reconexão. |
| 03 · Plantões e fadiga | A nona migração já incluía XP, embora a descrição da tabela estivesse desatualizada. A atribuição de dois profissionais ao mesmo serviço exigia validação. |
| 04 · Cenários e objetivos | O parecer separou a lista de progresso do veredito final da missão e registrou a regra de isolamento da origem. |
| 05 · Iluminação e personagens | Havia testes de navegador do escritório. Capturas estáticas não demonstravam fluidez, velocidade ou sincronização prolongada. |
| 06 · Entrevista de retrospectiva | A especificação cobria o tick fixo. Faltavam detalhes sobre o fluxo offline, a ordem das respostas, os papéis e a conciliação entre arquivo e banco. |
| 07 · Dificuldade, reputação e retomada | A descrição omitia duas migrações, exceções da retomada e o teste de quarentena seguido de uma nova reinicialização. |
| 08 · Qualidade e instalação | A auditoria encontrou 20 casos em oito arquivos, ícones PNG, ícone adaptável e geração do service worker. O documento ainda mencionava oito casos e um SVG. |
| 09 · HUD e acessibilidade | O contraste dos diálogos renderizados por portal precisava de verificação independente do controle de contraste. |
| 10 · Interações e movimento | O controlador da câmera já tratava arraste e pinça. O teste em aparelho físico ficou fora daquela rodada. |
| Comercial 01 · Infraestrutura legada | Os quatro tipos de equipamento modificavam o risco ou o impacto sobre cinco serviços existentes. A sala da versão atual tem estrutura fixa. |
| Comercial 02 · Triagem de logs | O servidor gerava e corrigia os desafios. A estimativa na interface deixava de fora parte dos fatores de cobrança. |
| Comercial 03 · Métricas e LiveOps | A abertura do socket por outro perfil alterou a atribuição da carreira, apesar da previsão de observação apenas para leitura. |
| Comercial 04 · Conquistas e carreira | O catálogo tinha 12 conquistas. O parecer distinguiu saldo, total vitalício, ganho por partida e as condições de vitória breve e mensal. |
| Comercial 05 · PDF executivo | O PDF apresentou cabeçalho válido. A verificação do total usou o Markdown e o código compartilhado com a entrevista. |
| Comercial 06 · Cenários personalizados | A exclusão de `custom` do catálogo era intencional. O reinício dependia do reenvio da configuração à rota própria. |

### Relatórios, dicionário e modelo

| Documento | Conteúdo verificado e observações |
|---|---|
| [VISUAL OVERHAUL AND GRAPHICAL AUDIT REPORT.md](../../audits/reports/VISUAL_OVERHAUL_AND_GRAPHICAL_AUDIT_REPORT.md) | Relatório visual anterior. As linhas 109 e 117 superestimam o conteúdo visível nas capturas de mitigação e encerramento. Ver a grade abaixo. |
| [AUDIT LEDGER DATA DICTIONARY.md](../../audits/specs/AUDIT_LEDGER_DATA_DICTIONARY.md) | Dicionário de dados. As 38 categorias do quadro têm correspondência literal nos emissores. Revisar a descrição de tempo da linha 18 e distinguir persistência de visibilidade ao vivo. |
| [post mortem template.md](../../audits/templates/post_mortem_template.md) | Modelo com nove seções. Separa fatos, incerteza, custo, contexto e ações humanas. Para conciliação, detalhar custos que não são runbooks. |
| Relatório local de incidente (ignorado pelo Git) | Exemplar local ignorado pelo Git. No tick zero, um incidente de treinamento resolvido por rollback mostra US$ 1.800 e causa não confirmada. Coerente com esse exemplo, sem redução de tráfego. Nenhum conteúdo local foi copiado para a execução. |

## Galeria conferida

Cada linha corresponde a um par de originais de 1.600 × 1.000 pixels. A inspeção usou prévias das imagens decodificadas e preservou os arquivos do repositório. O Playwright gerou as capturas da auditoria em outra pasta.

| Tela | Português | Inglês | Observação visual |
|---|---|---|---|
| `title-screen` | [PT](../../docs/screenshots/title-screen-pt.png) | [EN](../../docs/screenshots/title-screen.png) | Abertura com menu e escritório ao fundo. |
| `office-hud` | [PT](../../docs/screenshots/office-hud-pt.png) | [EN](../../docs/screenshots/office-hud.png) | Estado nominal, HUD e lista vazia de incidentes. |
| `service-map` | [PT](../../docs/screenshots/service-map-pt.png) | [EN](../../docs/screenshots/service-map.png) | Mapa dos cinco serviços. Alguns nomes aparecem truncados na captura. |
| `mitigations-panel` | [PT](../../docs/screenshots/mitigations-panel-pt.png) | [EN](../../docs/screenshots/mitigations-panel.png) | Sem serviço selecionado. A imagem orienta a selecionar um alvo e não demonstra o catálogo. |
| `upgrades-tree` | [PT](../../docs/screenshots/upgrades-tree-pt.png) | [EN](../../docs/screenshots/upgrades-tree.png) | Três ramos da árvore. A região inferior limita o que se vê da segunda fileira. |
| `active-incident` | [PT](../../docs/screenshots/active-incident-pt.png) | [EN](../../docs/screenshots/active-incident.png) | Alerta P2, cartão no painel e ação de reconhecimento. |
| `incident-detail` | [PT](../../docs/screenshots/incident-detail-pt.png) | [EN](../../docs/screenshots/incident-detail.png) | Contexto, latência, erros, impacto e ações. Uma faixa de alerta passa sobre a área de ações. |
| `log-triage` | [PT](../../docs/screenshots/log-triage-pt.png) | [EN](../../docs/screenshots/log-triage.png) | Terminal, filtros e linhas de logs sintéticos. |
| `tutorial` | [PT](../../docs/screenshots/tutorial-pt.png) | [EN](../../docs/screenshots/tutorial.png) | Destaque do rack e instrução guiada. |
| `flight-academy` | [PT](../../docs/screenshots/flight-academy-pt.png) | [EN](../../docs/screenshots/flight-academy.png) | Quatro módulos e acesso ao glossário. |
| `glossary` | [PT](../../docs/screenshots/glossary-pt.png) | [EN](../../docs/screenshots/glossary.png) | Busca e definições nas duas línguas. |
| `war-room` | [PT](../../docs/screenshots/war-room-pt.png) | [EN](../../docs/screenshots/war-room.png) | Sala em repouso e página de status sem pendências. Não documenta a pressão durante um incidente. |
| `post-match-debrief` | [PT](../../docs/screenshots/post-match-debrief-pt.png) | [EN](../../docs/screenshots/post-match-debrief.png) | Selo e cabeçalho aparecem antes das métricas. A pontuação e a linha do tempo anunciadas no relatório visual ainda não estão visíveis. |

Para as próximas capturas, condicionar o disparo a elementos visíveis do estado desejado. Em `frontend/e2e/capture-screenshots.spec.ts:74–82,192–193`, selecionar um serviço com incidente antes da captura de mitigação e aguardar o fim da apresentação das métricas antes de capturar o debrief. Testar que os conteúdos de referência existem antes de atualizar imagens versionadas.
