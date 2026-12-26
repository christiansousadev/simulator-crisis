# IncidentZero — IT Support & Operations Simulator

> [Auditorias dos jogos](./audits/reports/implementacoes/README.md) · [Galeria de capturas](./docs/screenshots/README.md) · A versão jogável inclui os dez jogos de suporte e operações — **Central de Suporte**, **Suporte Presencial**, **Investigação Técnica**, **Plantão Noturno**, **Gestão de TI**, **Provedor de Internet**, **Empresa de Suporte**, **Sala de Crise**, **Contra o Relógio** e **Sobrevivência** —, a carreira em TI de estagiário a CTO, o desafio diário, as lições da Academia de suporte, a campanha de seis missões, o modo livre e os cenários personalizados.

![Logo do IncidentZero](./frontend/public/shield-alert.svg)

[![CI](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml/badge.svg)](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Frontend](https://img.shields.io/badge/frontend-React%2018%20%7C%20TypeScript%20%7C%20Vite-3178c6.svg)](./frontend)
[![Backend](https://img.shields.io/badge/backend-FastAPI%20%7C%20Python%203.12-009688.svg)](./backend)

**Idioma:** [🇺🇸 English](./README.md) (padrão) · 🇧🇷 **Português** (você está aqui)

> **"Silencie os alarmes. Defenda o SLA. Sobreviva à auditoria."**

Você comanda a infraestrutura de uma empresa de tecnologia em tempo real. Quando o primeiro alerta chega, precisa descobrir qual serviço falhou, escolher uma resposta e explicar o impacto. Cada hora de indisponibilidade pesa no caixa, na reputação da empresa e no ritmo da equipe.

A sala de servidores já vem equipada com cinco racks fixos. Selecione um deles para ver a telemetria, investigar os logs e executar um runbook.

[Como jogar](#como-jogar-esta-versão) · [Instalação](#início-rápido) · [Capturas](#capturas-de-tela) · [Testes](#testes-e-controle-de-qualidade)

![Escritório isométrico com cinco racks, equipe de plantão e indicadores de serviço](./docs/screenshots/office-hud-pt.png)

---

## Como jogar esta versão

**Novo jogo** abre o catálogo de jogos. Os jogos aparecem por grupo: **Central de Suporte**, **Suporte Presencial**, **Investigação Técnica** e **Plantão Noturno**, em *Atendimento*; **Gestão de TI**, **Provedor de Internet** e **Empresa de Suporte**, em *Operações*; **Sala de Crise**, **Contra o Relógio** e **Sobrevivência**, em *Crises e desafios*; e **Clássico e Livre**, que abre o seletor da campanha de seis missões. No seletor clássico o alvo indica a próxima missão liberada. Clique em um cadeado para ler os requisitos. Antes de iniciar, escolha o ritmo. Também é possível abrir o modo livre ou criar uma missão com duração, caixa, dívida e incidentes programados.

| Dificuldade | Caixa inicial | Fator de risco |
| --- | ---: | ---: |
| Estagiário | US$ 320.000 | 0,7× |
| Padrão | US$ 250.000 | 1,0× |
| Caos | US$ 180.000 | 1,4× |

Para vencer no modo livre, complete pelo menos 720 horas e alcance um SLA de 99% ou mais. Ao longo dos primeiros 15 dias o risco sobe de 65% para 115% do fator escolhido. A receita é de US$ 400 por hora, com mais US$ 75 se o SLA atingir 99,9%. O painel inferior mostra o progresso, a receita bruta e o risco. Na primeira ocorrência, reconheça o alerta, investigue os logs e selecione a ação de recuperação. Consulte o relatório no histórico depois de resolver o incidente.

**Partida local.** Use a placa da empresa no rodapé do menu inicial para criar ou trocar de perfil. Os nomes e identificadores ficam no navegador. Todos os perfis do mesmo servidor local compartilham uma operação ativa. Salve antes de começar outra.

**Partida por convite.** Entre com a chave recebida do responsável pelo servidor. Cada conta tem uma empresa, uma operação ativa, carreira e relatórios próprios. Entrar de novo encerra a sessão anterior da mesma conta. Use **Sair** no menu inicial para pausar a partida e encerrar a sessão. Fechar a aba pode deixar o relógio correndo.

### Central de Suporte

Um turno das 08h às 16h (96 ticks de cinco minutos virtuais; cerca de 10 minutos em 1×). Ligações, chats e e-mails chegam à **Fila**, na parte de baixo. Abra um chamado para ver quem foi afetado e os dois prazos e então:

1. **Triagem** — escolha categoria e prioridade. A triagem sozinha não conta como resposta.
2. **Responder ou perguntar** — uma mensagem ou uma pergunta é a primeira resposta. O solicitante responde cinco minutos depois; a pergunta certa revela a causa (no *Caos*, também o alcance).
3. **Atribuir e iniciar** — escolha alguém com o nível necessário (N1, N2, N3) e a solução entre as opções da categoria. Uma solução errada é recusada pelo solicitante e o chamado volta com o prazo original. N1 escala para N2, N2 para N3.
4. **Acompanhar a confirmação** — o solicitante confirma cinco minutos depois do fim do trabalho.

A aba **Equipe** mostra a energia de cada pessoa (abaixo de 20, uma nova tarefa leva cinco minutos a mais) e oferece uma pausa para café de 15 minutos, desde que outra pessoa fique de plantão. A aba **Indicadores** mostra SLA, satisfação, primeira resposta, tempo de atendimento, resolução no primeiro contato, reabertura e backlog, sempre com a amostra. As pessoas nas mesas encenam o que o servidor confirma: ligação ao ouvido, escuta, digitação da solução, alívio após a confirmação, chamar um colega, ida até a máquina de café.

| Dificuldade | Chamados | Equipe | Para vencer às 16h |
| --- | ---: | --- | --- |
| Estagiário | 10 | 2 N1 · 1 N2 · 1 N3 | ≥ 7 fechados, SLA ≥ 70%, satisfação ≥ 65, nenhum P1 aberto (com dicas) |
| Padrão | 14 | 2 N1 · 1 N2 · 1 N3 | ≥ 11 fechados, SLA ≥ 80%, satisfação ≥ 75, nenhum P1 aberto |
| Caos | 18 | 1 N1 · 1 N2 · 1 N3 | ≥ 15 fechados, SLA ≥ 85%, satisfação ≥ 80, nenhum P1 aberto (alcance oculto até perguntar) |

A partida abre pausada em um briefing; o relógio corre depois de **Começar o turno**. Esconder a aba pausa o jogo. **Esc** oferece reiniciar, novo jogo, abandonar o turno (registrado como abandono) e as partidas salvas. A tela de resultado explica o que aconteceu, como isso afetou o resultado e o que experimentar, e permite repetir com a mesma semente. O **Histórico de partidas** (ícone de relógio) lista todos os jogos de suporte concluídos do perfil.

### Suporte Presencial

O mesmo turno das 08h às 16h, com um N1 e um N2 que resolvem no local. Os relatos são vagos (“O balcão da recepção parou”): pergunte o que aparece na tela para saber qual peça levar. Atribua um técnico que esteja na base e use **Enviar com peça** — uma unidade por viagem, de um estoque pequeno e compartilhado. A viagem corre no servidor: ida, inspeção ao chegar, reparo, teste, confirmação do solicitante e volta. Peça errada volta sem uso (a inspeção registra a pista) enquanto o prazo continua correndo. Quem ainda está a caminho pode ser chamado de volta. A aba **Campo** mostra o estoque, permite encomendar uma peça usada e lista as viagens. Racks são P2 e exigem o N2; às 16h todo P2 precisa estar fechado.

| Dificuldade | Chamados | Peças por tipo | Reposição | Para vencer |
| --- | ---: | ---: | ---: | --- |
| Estagiário | 8 | 3 | 15 min | ≥ 6 fechados, SLA ≥ 70%, nenhum P2 aberto (peça recomendada indicada) |
| Padrão | 12 | 2 | 20 min | ≥ 10 fechados, SLA ≥ 80%, nenhum P2 aberto |
| Caos | 16 | 1 | 30 min | ≥ 13 fechados, SLA ≥ 85%, nenhum P2 aberto |

### Investigação Técnica

Ondas de cinco reclamações parecidas: quatro têm a mesma causa e uma é um problema local. Pergunte se acontece em outra estação, vincule os relatos compartilhados à investigação da onda, peça a um N2 ou N3 que leia o histórico de mudanças, as métricas ou os logs, sustente uma causa com uma pista do solicitante e uma leitura técnica e deixe o N3 aplicar o procedimento. Cada pessoa vinculada confirma individualmente.

### Plantão Noturno

Das 22h às 06h com um N1 e um N2 presenciais e o N3 de sobreaviso em casa. Uma pendência herdada, a onda de reclamações parecidas à meia-noite, uma visita ao rack às 02h, um aviso de vendas antes do P1 das 03h30 e um item do fornecedor que só pode ser repassado. Acione o especialista na aba **Plantão** (ele responde após uma espera e aceita trabalho por uma hora); pausas e visitas precisam deixar alguém na mesa. Depois das 05h escreva a passagem: para cada pendência, o responsável da manhã, a próxima ação e quando retomar. A equipe da manhã chega às 05h30.

| Dificuldade | Chamados | Energia presencial | N3 responde em | Acionamentos | SLA |
| --- | ---: | ---: | ---: | ---: | ---: |
| Estagiário | 10 | 60 | 5 min | 4 | 70% |
| Padrão | 12 | 40 | 10 min | 3 | 80% |
| Caos | 14 | 25 | 15 min | 2 | 85% |

### Contra o Relógio

Das 08h às 12h em quatro ondas fixas (08h00, 08h50, 09h50 e 10h50), com a mesma sequência sempre que você repete. Os casos de uma onda só aparecem quando ela chega. A aba **Relógio** mostra as ondas, a próxima e os pontos até agora; a fila pode ser ordenada por risco de atraso, tempo de serviço, nível ou prioridade. Vença com o mínimo de fechamentos, o SLA mínimo e nenhum P1 aberto. O servidor calcula o placar uma única vez: P1 120, P2 80, P3 50, P4 30 (metade se atrasado), −15 por reabertura e 10 pontos a cada cinco minutos restantes quando tudo estiver fechado.

| Dificuldade | Casos por onda | Equipe | Para vencer |
| --- | ---: | --- | --- |
| Estagiário | 2 | 2 N1 · 1 N2 · 1 N3 | ≥ 6 fechados, SLA ≥ 70% (com nível sugerido) |
| Padrão | 3 | 1 N1 · 1 N2 · 1 N3 | ≥ 10 fechados, SLA ≥ 80% |
| Caos | 4 | 1 N1 · 1 N2 · 1 N3 | ≥ 14 fechados, SLA ≥ 85% |

### Sala de Crise

Quedas de autenticação, pagamentos, gateway de API e notificações chegam durante um turno, cada uma com relatos de setores diferentes. Na aba **Crise**, dê a cada incidente um líder N2, vincule os relatos à queda certa, leia as evidências, sustente uma causa e deixe o N3 aplicar a correção. Publique *Investigando*, *Identificado* e *Mitigando* na ordem — o painel só oferece cada etapa quando o registro a sustenta — e acompanhe duas verificações saudáveis antes de o serviço contar como restaurado. A confiança da operação cai com primeiro informe atrasado e restauração fora do prazo; em zero, a crise está perdida.

| Dificuldade | Quedas | Relatos cada | Líderes | Primeiro informe | Restaurar | Confiança |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Estagiário | 2 | 2 | 2 | 20 min | 150 min | 100 |
| Padrão | 3 | 3 | 2 | 15 min | 120 min | 90 |
| Caos | 4 | 4 | 3 | 10 min | 100 min | 80 |

### Sobrevivência

Uma operação de 24 horas que só termina quando você encerra ou colapsa. As equipes trocam às 08h, 16h e 00h; cada turno traz quatro ondas crescentes de chamados e uma ou duas quedas para coordenar como na Sala de Crise. A aba **Operação** reúne o reforço N2 (uma ficha, uma hora de ajuda), o N3 de sobreaviso da madrugada, cada variação de estabilidade com o chamado ou a queda que a causou e a passagem para a próxima equipe. Entre os turnos um balanço segura o relógio: continue, salve ou encerre com o recorde (500 por turno completo, 10 por chamado no SLA, 50 por crise restaurada no prazo e a estabilidade restante). Mais chamados abertos que o limite (24/20/16) ou estabilidade zerada encerram a partida.

### Gestão de TI

Um mês de 20 dias úteis coordenando a TI interna com uma verba única em reais. A aba **Gestão** mostra a equipe e as diárias, o treinamento (um N1 ou N2 vai ao quadro por uma hora e é promovido), a contratação para o dia seguinte, o substituto do dia, a prevenção de impressoras ou do ERP, a política de distribuição, a projeção de caixa e os lançamentos. Cada dia fecha às 16h com folha, moral e balanço; o mês traz integrações de funcionários, o N2 afastado no dia 6, uma falha do ERP após atualização no dia 12 e uma mudança de setor no dia 19. No dia 20 a diretoria confere SLA, satisfação, moral, caixa restante, nenhum P1/P2 aberto e 95% dos chamados fechados.

### Empresa de Suporte

Dois meses (40 dias úteis) dirigindo uma prestadora de serviços de TI. Comece com um escritório contábil e um supermercado; assine novos clientes quando reputação, equipe e caixa permitirem (taxa de 10%, começa no dia seguinte), cumpra o SLA e a satisfação de cada contrato e ofereça um crédito de serviço quando um contrato estiver em risco. Dois dias ruins seguidos cancelam um contrato. Receita e folha são diárias, tudo em reais; o resultado compara receitas, gastos, lucro, carteira e metas.

### Provedor de Internet

Um turno no centro de operações de um provedor fictício: 600 assinantes em três áreas atrás de um enlace de trânsito compartilhado. Na aba **Rede**, leia um segmento (N2/N3), declare a queda numa leitura anormal, vincule os relatos da área, informe-os e envie a equipe de campo ou escolha entre a contingência do N3 e a espera pelo fornecedor. Cada assinante-minuto sem serviço conta uma vez; um assinante com um segundo problema, local, ainda recusa a correção da área.

### Desafio diário

Uma missão curta por dia, pelo menu inicial ou pelo catálogo: a data UTC do servidor escolhe o jogo (Central, Investigação, Presencial ou Contra o Relógio), a semente e uma meta extra; a dificuldade é sempre Padrão. O primeiro início é a tentativa oficial; as demais partidas são treino. **Meus resultados** guarda tentativas, pontos e a sequência de vitórias. Desafios diários nunca alteram a carreira.

### Treino com imprevistos

Na seleção de dificuldade, ative **Imprevistos** para praticar decisões extras em partidas avulsas. Na Central, escolha os destinatários de uma atualização em grupo. No Suporte Presencial, reúna duas visitas em uma rota ou reserve a peça necessária. No Provedor, peça a leitura da região afetada. Na Empresa de Suporte, conceda crédito ou priorize o próximo contato antes de abrir o novo dia. A equipe mostra fechamentos por hora de serviço e quantos cumpriram os prazos sem reabertura.

### Academia de suporte

Lições curtas de treino no grupo **Academia de suporte** do catálogo, com um único nível e sem XP de carreira: **Triagem** (quatro chamados; a primeira triagem precisa ter a categoria e a prioridade reais), **Diagnóstico** (cinco queixas com palavras diferentes — ERP lento, pedidos sumidos, folha, relatórios vazios, aplicativo comercial parado — escondem um problema no banco de dados; na segunda rodada uma queixa da folha é a permissão de uma única pessoa) e **Visita** (duas visitas, cada uma resolvida na primeira ida). A lição termina assim que tudo é fechado.

**Esc → Partidas salvas.** Depois da primeira hora, pause uma operação em andamento e escolha um dos três espaços do perfil ou da conta. A partida volta em pausa. O saldo da carreira, as conquistas e os cosméticos são preservados ao carregar.

Na barra superior, o botão com três pontos coloridos abre os indicadores de dívida, moral e reputação. Em telas a partir de 2160 pixels de largura, esses valores aparecem diretamente na barra.

Em **Configurações**, ajuste os gráficos, o tamanho do texto nos painéis, as faíscas, o tremor da câmera, o movimento reduzido e o som. A equipe usa passos ligados à distância percorrida, com apoio dos pés, viradas e gestos de trabalho. A câmera aproxima o serviço em crise e volta ao enquadramento anterior quando você fecha o detalhe.

## Capturas de Tela

[Galeria completa em português e inglês](./docs/screenshots/README.md) · [Validação de 22/12/2026](./audits/reports/implementacoes/Q01/README.md) · [Redesenho dos menus](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md)

### Central de Suporte

| O catálogo de jogos | Os primeiros chamados do turno |
| --- | --- |
| ![Catálogo com Central de Suporte e Clássico e Livre](./docs/screenshots/modos/catalog/catalog-pt.png) | ![Fila com dois chamados de impactos diferentes e o painel do chamado](./docs/screenshots/modos/help_desk/queue-pt.png) |
| **Escalonamento de N1 para N2** | **Resultado do turno** |
| ![Chamado escalado para N2 mantendo histórico e prazo](./docs/screenshots/modos/help_desk/escalation-pt.png) | ![Resultado do turno com metas, indicadores e orientações](./docs/screenshots/modos/help_desk/shift-result-pt.png) |

### Suporte Presencial

| A caminho com a maleta | Reparo no rack |
| --- | --- |
| ![Técnica caminhando pelo corredor com a maleta](./docs/screenshots/modos/field_support/route-pt.png) | ![Técnica agachada diante do rack dentro da sala de servidores](./docs/screenshots/modos/field_support/repair-pt.png) |

### Investigação Técnica

| Evidência e a pista do solicitante | Hipótese sustentada, procedimento em andamento |
| --- | --- |
| ![Investigação com uma leitura de métricas e a pista do solicitante selecionadas](./docs/screenshots/modos/technical_investigation/evidence-pt.png) | ![Hipótese sustentada com o N3 aplicando o procedimento](./docs/screenshots/modos/technical_investigation/diagnosis-pt.png) |

### Plantão Noturno

| P1 das 03h30 com o N3 online remotamente | Passagem para a manhã às 05h30 |
| --- | --- |
| ![Escritório à noite com o P1 aberto e o cartão do especialista de sobreaviso](./docs/screenshots/modos/night_shift/on-call-pt.png) | ![Editor da passagem completo enquanto a equipe da manhã chega](./docs/screenshots/modos/night_shift/handoff-pt.png) |

### Contra o Relógio

| A onda das 08h50 | Placar com bônus de tempo |
| --- | --- |
| ![Faixa de ondas na barra superior e o P1 de vendas recém-chegado](./docs/screenshots/modos/time_attack/rush-pt.png) | ![Placar de 840 pontos com atendimento, reaberturas e bônus de tempo](./docs/screenshots/modos/time_attack/score-pt.png) |

### Sala de Crise

| Duas quedas, a segunda sem líder | Resultado com a linha do tempo |
| --- | --- |
| ![Aba Crise com a confiança e dois cartões de incidente](./docs/screenshots/modos/crisis_room/parallel-incidents-pt.png) | ![Resultado da crise com os pontos e a linha do tempo de três quedas](./docs/screenshots/modos/crisis_room/debrief-pt.png) |

### Sobrevivência

| O balanço entre turnos | Colapso pelo limite da fila |
| --- | --- |
| ![Balanço do turno com estabilidade, fichas e placar em jogo](./docs/screenshots/modos/survival/shift-summary-pt.png) | ![Recorde de sobrevivência encerrado por 20 chamados abertos acima do limite de 16](./docs/screenshots/modos/survival/collapse-pt.png) |

### Gestão de TI e Empresa de Suporte

| Planejamento do primeiro dia | A carteira de clientes |
| --- | --- |
| ![Aba Gestão com a equipe, projeção de caixa e lançamentos](./docs/screenshots/modos/it_management/shift-planning-pt.png) | ![Carteira com dois clientes e quatro oportunidades](./docs/screenshots/modos/managed_services/client-portfolio-pt.png) |

| Proposta antes de assinar | Balanço do mês |
| --- | --- |
| ![Taxa de adesão da clínica e saldo após a assinatura](./docs/screenshots/modos/managed_services/clinic-proposal-pt.png) | ![Resultado da equipe ao final de vinte dias](./docs/screenshots/modos/it_management/monthly-review-pt.png) |

### Provedor de Internet e Desafio diário

| Queda no Norte e a equipe | O desafio de hoje |
| --- | --- |
| ![Aba Rede com a leitura do Norte e a queda declarada](./docs/screenshots/modos/isp_support/north-outage-pt.png) | ![Painel do desafio diário com a edição, a meta extra e meus resultados](./docs/screenshots/modos/daily_challenge/daily-briefing-pt.png) |

### Carreira em TI

Comece como estagiário e suba de cargo vencendo missões reais: a Central, a Central com cinco fechamentos de primeiro contato, o Suporte Presencial com três visitas de primeira, a Investigação com uma hipótese certa na primeira tentativa, o Provedor de Internet restabelecendo a fibra do Norte (Especialista em Redes), o Plantão Noturno com passagem válida mais Contra o Relógio (Coordenador de TI), a Gestão de TI com caixa positivo (Gerente de TI), a Empresa de Suporte mais a Sala de Crise (Diretor de Tecnologia) e a Sobrevivência encerrada após dois turnos completos (CTO). O XP e cada promoção são decididos pelo servidor e contam uma única vez; partidas avulsas, lições e desafios diários não mudam a carreira. O painel do CTO mostra uma retrospectiva das tentativas, das vitórias por jogo e das promoções.

| Entrega do crachá | Próxima missão e linha do tempo |
| --- | --- |
| ![Promoção a Técnico de Suporte com a entrega do crachá](./docs/screenshots/modos/career/promotion-pt.png) | ![Painel da carreira com XP, missão de Analista N1 e linha do tempo](./docs/screenshots/modos/career/mission-progress-pt.png) |

| Retrospectiva do CTO | Lição da Academia de suporte |
| --- | --- |
| ![Painel do CTO com tentativas, vitórias por jogo e cada promoção](./docs/screenshots/modos/career/cto-retrospective-pt.png) | ![Lição de diagnóstico com cinco relatos diferentes vinculados a uma causa no banco de dados](./docs/screenshots/modos/academy/diagnosis-lesson-pt.png) |

### Entrada e partidas

| Entrar com a chave de convite | O menu inicial |
| --- | --- |
| ![Entrar com a chave de convite](./docs/screenshots/access-pt.png) | ![Menu inicial ao lado do escritório](./docs/screenshots/title-screen-pt.png) |
| **Escolher a missão e a dificuldade** | **Salvar ou retomar a partida** |
| ![Escolher a missão e a dificuldade](./docs/screenshots/campaign-pt.png) | ![Salvar ou retomar a partida](./docs/screenshots/saved-games-pt.png) |

### Treinamento e melhorias

| Selecionar um módulo da academia | Seguir o tutorial no escritório |
| --- | --- |
| ![Selecionar um módulo da academia](./docs/screenshots/flight-academy-pt.png) | ![Seguir o tutorial no escritório](./docs/screenshots/tutorial-pt.png) |
| **Consultar o glossário de SRE** | **Investir em melhorias** |
| ![Consultar o glossário de SRE](./docs/screenshots/glossary-pt.png) | ![Investir em melhorias](./docs/screenshots/upgrades-tree-pt.png) |

### Do alerta ao diagnóstico

| Reconhecer o alerta de incidente | Rastrear dependências no mapa |
| --- | --- |
| ![Reconhecer o alerta de incidente](./docs/screenshots/active-incident-pt.png) | ![Rastrear dependências no mapa](./docs/screenshots/service-map-pt.png) |
| **Inspecionar o serviço afetado** | **Investigar os logs** |
| ![Inspecionar o serviço afetado](./docs/screenshots/incident-detail-pt.png) | ![Investigar os logs](./docs/screenshots/log-triage-pt.png) |

### Recuperação e análise

| Escolher um runbook de recuperação | Comunicar o andamento da resposta |
| --- | --- |
| ![Escolher um runbook de recuperação](./docs/screenshots/mitigations-panel-pt.png) | ![Comunicar o andamento da resposta](./docs/screenshots/war-room-pt.png) |
| **Revisar a cadeia de causas** | **Conferir o resultado da missão** |
| ![Revisar a cadeia de causas](./docs/screenshots/incident-causal-chain-pt.png) | ![Conferir o resultado da missão](./docs/screenshots/post-match-debrief-pt.png) |

### Vídeos do jogo

[Passeio pelo escritório](./audits/reports/visual-polish-and-living-office/evidence/video-office-calm-and-cinematic.webm) · [Movimentos dos personagens](./audits/reports/visual-polish-and-living-office/evidence/video-people-close-up.webm) · [Resposta a uma crise](./audits/reports/visual-polish-and-living-office/evidence/video-crisis.webm)

---

## Funcionalidades e Mecânicas Principais

### 1. Operação e Simulação de Falhas em Cascata
- **Microsserviços Interdependentes:** Grafo de dependências central de 5 microsserviços com nós de infraestrutura dinâmicos, onde a degradação de serviços upstream propaga latência e falhas para componentes dependentes.
- **Ciclo de Vida de Incidentes (P1 e P2):** Serviços críticos geram incidentes P1 e serviços padrão geram P2. A severidade define sobretaxas financeiras, penalidades de MTTA e a erosão da satisfação do usuário (moral / user happiness).
- **Investigação com Causa Raiz Oculta:** A causa raiz do problema permanece sob sigilo (névoa operacional) até que a equipe realize a triagem de logs ou aloque engenheiros para investigação.
- **Log Triage Interativo:** Gaveta retrô de terminal CRT com streaming de logs contendo timestamps e filtros por nível (ERROR, WARN, INFO); selecionar uma linha com evidência concreta confirma a causa raiz e libera mitigações de alta eficácia.
- **Catálogo de Runbooks Contextuais:** Ações de mitigação com custo financeiro, eficácia determinística baseada na compatibilidade com a causa raiz (`formulas.MITIGATION_EFFECTIVENESS` com limiar de 0.70 para resolução completa), variação de Dívida Técnica (TDI), tempo de cooldown e restrições operacionais.

### 2. Métricas de SRE e Governança
- **Janela Móvel de SLA:** Calculada continuamente sobre uma janela deslizante de até 720 amostras (1 amostra por hora/tick no jogo). Adota meta de benchmark de 99.90% (`SLA_BENCHMARK`); cair abaixo do limiar regulatório de 99.00% (`SLA_BREACH_THRESHOLD`) após o período de carência de 24 ticks (`BREACH_GRACE_TICKS`) acarreta uma sanção regulatória emergencial (`SLA_BREACH_EMERGENCY_SANCTION`), emitindo alerta de não-conformidade sem encerrar a sessão imediatamente.
- **Error Budget e Congelamento de Features:** Derivado do benchmark de 99.90% (orçamento total de erro de 0.10%). O congelamento de deploys é acionado automaticamente quando o error budget zera, bloqueando temporariamente entregas arriscadas e restringindo as operações a runbooks de remediação até que a disponibilidade se recupere.
- **Caixa Operacional e Falência:** Custos operacionais contínuos (servidores em nuvem, salários e multas de conformidade) consomem o saldo financeiro. Atingir saldo zero ($0,00) acarreta liquidação por falência (`BANKRUPTCY_LIQUIDATION`), encerrando a partida de forma definitiva.
- **Índice de Dívida Técnica (TDI):** Soluções improvisadas aumentam o TDI, impondo juros operacionais que elevam o MTTR e amplificam o risco de incidentes futuros.
- **Reputação com o Conselho e Dilemas do CAB:** Votações periódicas do Change Advisory Board (orçamento vs. dívida técnica vs. moral vs. reputação) com impactos duradouros na confiança corporativa.

### 3. Gestão de Equipe e Plantão (On-Call)
- **Contratação de Engenheiros:** Recrute profissionais em 4 competências essenciais correspondentes às especializações dos serviços: Autenticação (`auth`), Pagamentos (`payments`), API Gateway & Mensageria (`gateway`) e Bancos de Dados (`db`).
- **Rotação de Turnos e Fadiga:** Alterne turnos de plantão; incidentes contínuos consomem energia (stamina) e elevam o estresse, aumentando a chance de erros operacionais e lentidão de resposta.

### 4. Infraestrutura e Árvore Tecnológica
- **Upgrades da Tech Tree:** Seis compras únicas divididas em três ramos:
  - *Observabilidade:* Rastreamento Distribuído (APM), Detecção Preditiva de Anomalias (aviso 5 ticks antes).
  - *Resiliência:* Clusters Multi-AZ, Pipelines de CI/CD Automatizados.
  - *Instalações:* Máquina de Espresso Comercial (queda de moral mais lenta), Cadeiras Ergonômicas (fadiga de plantão mais lenta).
- **Sala de servidores pronta:** Racks e unidades de refrigeração já estão no lugar. Selecione um rack para inspecionar o serviço, investigar incidentes e aplicar runbooks. A aba Melhorias permite reforçar a confiabilidade.

### 5. Cenários Roteirizados e Modos de Jogo
- **Modo Sandbox:** Simulação livre com configurações ajustáveis de dificuldade (Estagiário, Padrão, Caos Total).
- **Black Friday Rush:** Pico extremo de tráfego sob rigorosos requisitos de SLA; só runbooks de capacidade valem contra a sobrecarga.
- **Chaos Engineering Drill:** Injeções aleatórias de falhas; vença terminando sem nenhuma violação regulatória.
- **Infiltração de Ransomware:** Movimento lateral a partir de um serviço de borda comprometido; ponha os nós infectados em quarentena antes que o banco principal caia.
- **DDoS Global Attack:** Inundação de tráfego em ondas; mantenha o gateway da API acima de 80% de disponibilidade e os incidentes de pagamento curtos.
- **Deployment Rollback Emergency:** Um canary defeituoso vaza memória em dois serviços; faça a triagem dos dois e restaure-os antes do fim do tempo.
- **Third-Party Provider Outage:** Os provedores de pagamento e de notificação caem e não têm conserto interno; limite o raio de impacto até a volta deles.
- **Cenários Customizados:** Editor e carregador integrado de cenários com validação estrita de schema JSON para definição de multiplicadores de risco, regras de falha e eventos roteirizados.

### 6. Dossiê de Pós-Incidente, Auditoria e Auditor IA
- **Dossiê Unificado de Incidente:** Registro estruturado consolidando a linha do tempo forense, métricas de MTTA/MTTR, impacto financeiro e mitigações adotadas.
- **Post-Mortems Estruturados para Conformidade:** Geração de relatórios técnicos em Markdown e relatórios executivos em PDF alinhados com controles de governança no estilo SOX-404 e SOC 2, validados por um **checksum de conteúdo** (hash SHA-256 para integridade de trilha de auditoria).
- **Entrevista de Auditoria com IA:** Sessão interativa de defesa pós-incidente na qual um auditor virtual interroga o operador sobre decisões tomadas, demoras e medidas preventivas. Todas as propostas de multas ou isenções geradas pela IA são validadas e aplicadas pelo servidor backend sob estrita idempotência.

### 7. Carreira e Replayability
- **Registros Permanentes de Carreira:** Armazenamento persistente (`CareerRecord`) no banco SQLite contendo resultados de partidas, dificuldade, SLA mantido, dias sobrevividos e prestígio acumulado.
- **Hall da Fama:** Painel de carreira rastreando recordes pessoais, histórico detalhado de runs e estatísticas consolidadas.
- **Conquistas e Postos Operacionais:** 12 conquistas desbloqueáveis e 5 Postos Operacionais (Ranks) conquistados por excelência em governança.
- **Cosméticos e Recomendação de Desafio:** Personalização visual do escritório e recomendação dinâmica do próximo desafio derivada do progresso da carreira, cenários concluídos, histórico de dificuldade e conquistas pendentes.

---

## War Room Tático e Game Feel

- **Escritório Isométrico Vivo:** Uma empresa de 30×15 tiles numa quadra da cidade: recepção, data center, bancadas de engenharia e espaço de reunião rápida, sala de reuniões, copa e uma ala leste com a diretoria, um NOC que evolui de canteiro de obras a parede de vídeo completa e um café. O mobiliário segue um contrato de escala real, as cadeiras são em camadas para que as pessoas sentem *dentro* delas, e melhorias e contratações fazem o escritório crescer visivelmente.
- **Luz com Função:** Sete fases suavemente mescladas (madrugada, amanhecer, manhã, meio-dia, tarde, pôr do sol, noite), com faixas de sol no piso, poças de luz interna e reflexos nas janelas; um horizonte vivo com janelas acesas, trânsito distante, nuvens e chuva ocasional. Incidentes iluminam só o equipamento afetado — pulso vermelho forte e giroflex no P1, âmbar no P2, brilho sutil no P3/P4 — e voltam ao normal após a resolução; não há mais filtro vermelho na tela inteira.
- **Racks que Reagem:** Racks saudáveis, degradados e fora do ar mudam de tom, padrão de LED e efeitos com transições encenadas, um tremor único na falha e uma sequência de recuperação (faixa de varredura, LEDs ficando verdes, selo "RESTAURADO", confete pixelado). As ventoinhas forçam em degradação e desaceleram até parar quando o rack cai, e chips de valor sobem de onde foram ganhos: `+SLA` no rack restaurado, `-$` no rack sob runbook, `+XP` na mesa do engenheiro.
- **Equipe de Verdade no Escritório:** As mesas ficam vagas até você contratar. Os novos engenheiros entram pela recepção até a mesa, correm à sala de servidores quando o serviço deles tem incidente e vão à copa quando descansam.
- **Personagens com Peso:** Cada pessoa é um personagem 2.5D articulado e animado proceduralmente: um esqueleto 3D (IK de dois ossos em braços e pernas) projetado pela mesma projeção do escritório, então gira continuamente e encara qualquer direção. Os pés ficam travados no mundo (sem deslizar), o sobe-e-desce do quadril vem do alcance das pernas, e caminhadas e corridas têm antecipação, contrabalanço dos braços, inclinação e frenagem. A aparência é determinística por pessoa (altura, físico, pele, rosto, cabelo, barba, óculos, roupa por função, acessórios). Digitam no teclado de verdade, alternam o olhar entre monitores, tomam café, inspecionam racks (inclinar, agachar, notebook), conversam e apresentam, mostram expressões (sobrancelhas, olhos, boca, piscadas), se assustam com o alarme, param para olhar o rack em falha, correm até ele e comemoram quando volta.
- **Um Escritório Vivo:** Um sistema de comportamento (tarefas pontuadas por utilidade sobre rotinas individuais, com reserva de cada cadeira, posição e objeto compartilhado) preenche os momentos calmos com idas ao café e conversas na cafeteira, um colega pedindo ajuda na mesa, stand-ups, pingue-pongue, ligações perto da janela, visitas à cafeteria, executivos discutindo indicadores e operadores no painel do NOC. Visitantes são recebidos na recepção e levados à diretoria; um técnico de campo verifica equipamentos. As pessoas ambientes formam um elenco separado que nunca conta como equipe. Num P1 cada pessoa reage no seu próprio tempo, os passatempos param, os responsáveis têm preferência de passagem, os executivos acompanham pelo NOC e a equipe se reúne na sala de guerra; depois vêm alívio, uma pequena comemoração e a volta gradual às mesas. Veja [`BEHAVIOUR_SYSTEM.md`](./docs/art-direction/BEHAVIOUR_SYSTEM.md).
- **Câmera Enquadrada pelas Pessoas:** Visões estratégica, operacional (padrão, pessoas com ~65 px em 1600×1000) e detalhada (~110 px) calculadas a partir do tamanho da janela; `Z` alterna entre elas, `O` enquadra o escritório inteiro, `Shift+1…8` vai a um setor, `Backspace` volta ao enquadramento anterior, clique duplo em uma pessoa (ou na ficha dela) para acompanhá-la, e um passeio cinematográfico opcional (`V`) percorre pessoas trabalhando e os ambientes. Qualquer comando manual — roda do mouse, arraste, teclado, botões, minimapa, seleção de pessoa ou rack, toque — devolve o controle; um novo P1 pode levar a câmera parada até o rack em falha (desativável em Configurações → Câmera). O minimapa mostra todos ao vivo.
- **Vida Ambiente:** A porta do datacenter desliza quando alguém passa, cadeiras vazias ficam afastadas da mesa, mesas vagas entram em screensaver, luminárias acendem piscando ao anoitecer, plantas balançam quando alguém passa correndo e a almofada do sofá afunda sob quem se recosta. O tremor de tela move só o cenário do escritório, nunca o HUD.
- **HUD Legível:** Os números contam suavemente até o novo valor, os gastos saem do contador de caixa como chips com rótulo ("-US$ 1.800 · Rollback"), o custo fixo aparece como uma tendência discreta, os medidores piscam ao cruzar uma faixa e o cooldown dos runbooks varre suave e brilha quando fica pronto.
- **Listas com Memória:** Os incidentes se ordenam por urgência e trazem a trilha Novo → Reconhecido → Investigado → Mitigando → Resolvido, com a próxima ação sempre visível; novas linhas do ledger ganham destaque; cards resolvidos recebem um carimbo antes de sumir.
- **Tutorial Interativo:** Um guia com destaques que aponta o rack, o card, os botões e os runbooks reais, espera você agir e cria um incidente de treino garantido. Reveja quando quiser pelo botão de ajuda ou pelo menu de pausa.
- **Um Lugar, Não uma Pilha de Menus:** O menu inicial é a parede da recepção da sua empresa, com o escritório de verdade funcionando ao lado. Um cabo de rede amarelo se conecta à opção escolhida. Cada um dos dez jogos, as três aulas, a operação clássica, a carreira e o desafio diário têm a própria cena isométrica. Os níveis são comparados linha a linha com os números que o servidor usa, o turno começa com uma ordem de serviço presa por um clipe e termina com a mesma folha preenchida. A pausa mantém o turno à vista, as partidas salvas ficam em gavetas de disco e os recordes, em uma prateleira de troféus. Tudo funciona com setas, Enter e Escape. Veja a [direção de arte dos menus](./docs/art-direction/MENU_ART_DIRECTION.md).
- **Áudio Procedural:** Um único grafo Web Audio com seis barramentos (geral, música, ambiente, interface, alertas, efeitos), cada um com seu controle de volume salvo entre sessões; alertas distintos de P1 a P4 que abaixam a música, limite de vozes por categoria, sons espaciais vindos do movimento real (passos quando o pé toca o chão, cadeiras, digitação, portas, café), ruído de escritório, ventilação dos servidores, conversas murmuradas, chuva e trânsito. Veja [`docs/AUDIO.md`](./docs/AUDIO.md).
- **Acessibilidade:** Ajuste de Movimento (sistema, reduzido, completo) que troca a animação decorativa por estados estáticos sem esconder nenhuma mensagem, modos de alto contraste e seguro para daltonismo, diálogos com foco preso e pilha de Esc, regiões ao vivo para avisos e listas alcançáveis pelo teclado.

### Atalhos de Teclado

| Tecla | Ação |
|---|---|
| `Espaço` | Pausar ou retomar |
| `1` `2` `5` | Velocidade do jogo |
| `I` `M` `C` `U` `R` `A` `G` `W` | Abas do dock: incidentes, diretivas, conformidade, upgrades, equipe, conquistas, métricas, war room |
| `D` | Recolher ou expandir o dock |
| `[` `]` | Incidente aberto anterior ou seguinte |
| `?` `H` | Abrir a Academia SRE (ajuda) |
| Setas, `+` `-`, `Home` | Mover, aproximar e redefinir a câmera |
| `Z` / `O` / `F` | Alternar nível de zoom / enquadrar o escritório inteiro / parar de acompanhar uma pessoa |
| `Shift+1…8` | Ir a um setor (data center, engenharia, sala de guerra, copa, recepção, diretoria, NOC, cafeteria) |
| `Backspace` | Voltar ao enquadramento anterior da câmera |
| `V` | Iniciar ou encerrar o passeio cinematográfico |
| `Esc` | Fecha o diálogo do topo ou abre o menu de pausa |

Os atalhos ficam mudos enquanto houver um diálogo aberto.

---

## Autoridade do Servidor e Persistência

O backend FastAPI calcula o SLA, movimenta o caixa, processa os incidentes e avalia os objetivos da missão. A interface envia comandos por HTTP e recebe o estado da partida pelo WebSocket.

O motor grava o progresso no SQLite. Quando o servidor reinicia, o jogo recupera o último estado salvo e deixa o relógio pausado. A recuperação inclui incidentes, melhorias, histórico do SLA, tempos de espera das ações, mensagens da sala de crise e a etapa publicada na página de status. No modo hospedado, entre novamente para continuar.

---

## Visão Geral da Arquitetura

- **Frontend:** React 18, Vite 8, TypeScript, Tailwind CSS, Lucide Icons, gerenciamento de estado Zustand, cliente WebSocket. Testado com Vitest 5 e Playwright.
- **Backend:** Python 3.12, FastAPI, motor de ticks determinístico (1 tick = 1 hora no jogo), SQLAlchemy, SQLite, Pydantic v2. Testado com pytest.
- **Migrações de Banco de Dados:** O [Alembic](https://alembic.sqlalchemy.org/) controla o versionamento do schema e aplica migrações automaticamente na inicialização (`alembic upgrade head`).
- **Telemetria.** O WebSocket transmite o estado dos racks, métricas, incidentes e alertas. As rotas de acesso estão na [referência da API](#principais-endpoints-da-api).
- **Auditoria.** O SQLite registra os eventos operacionais e de governança. Ao reiniciar uma operação, o motor arquiva o histórico anterior com uma soma de verificação.
- **Entrevista após o incidente.** O auditor por regras funciona sem chave. A instalação local permite configurar um provedor compatível com OpenAI por meio de `LLM_API_BASE_URL`, `LLM_API_KEY` e `LLM_MODEL_ID`. O Compose hospedado mantém essa integração externa desativada.

Consulte o [ARCHITECTURE.md](./ARCHITECTURE.md) (em inglês) para diagramas técnicos completos, fórmulas matemáticas e schemas do banco de dados.

---

## Início Rápido

### Hospedagem por convite

Para um grupo pequeno, use [`compose.hosted.yml`](./compose.hosted.yml) separadamente do Compose local. O Caddy recebe HTTPS e WSS. O backend mantém um banco SQLite por conta. Siga o [guia de publicação e recuperação](./docs/HOSPEDAGEM.md) para configurar o domínio, emitir e trocar chaves, fazer backup e testar a restauração.

### Instalação local

As opções abaixo iniciam uma partida sem login em uma máquina de confiança. Mantenha as portas locais privadas. Para os scripts e a instalação manual, use Python 3.12 e Node.js 24.x a partir de 24.15. Para a opção B, basta o Docker com Compose.

#### Opção A — Scripts de Inicialização Automática

```bash
# Windows PowerShell
.\start.ps1

# macOS / Linux / Git Bash
bash start.sh
```

Ambos os scripts verificam os pré-requisitos, criam o ambiente virtual do backend, instalam as dependências de Python e Node e iniciam simultaneamente os servidores de desenvolvimento do FastAPI e do Vite. Se a porta 8000 estiver ocupada, o backend passa automaticamente para a 8010 e o frontend é apontado para ela; os scripts exibem as URLs da API e da interface ao iniciar (`bash start.sh <porta_backend> <porta_frontend>` / `.\start.ps1 -Port <n> -FrontendPort <n>` escolhem as portas explicitamente).

#### Opção B — Docker Compose

```bash
docker compose up --build
```

A interface fica em `http://localhost:5173` e a API em `http://localhost:8000`. O save SQLite fica no volume nomeado `backend-data` (`/app/data/incidentzero.db`), então sobrevive a `docker compose down` e a rebuilds do container (`docker compose down -v` apaga tudo). Os relatórios e entrevistas de post-mortem são gravados na pasta `./audits/` montada do host. O backend expõe um healthcheck em `/api/health` e o container do frontend só sobe depois que ele estiver saudável.

#### Opção C — Manual (Dois Terminais)

**Terminal do backend.** A partir da raiz, crie o ambiente virtual e ative-o com o comando do seu sistema.

```sh
cd backend
python -m venv .venv
```

| Windows PowerShell | Linux / macOS (Bash) | Windows (Git Bash) |
| --- | --- | --- |
| `.\.venv\Scripts\Activate.ps1` | `source .venv/bin/activate` | `source .venv/Scripts/activate` |

```sh
python -m pip install -r requirements-dev.txt
python -m uvicorn app.main:app --reload --port 8000
```

*As migrações de banco de dados rodam automaticamente na inicialização pelo Alembic.*

**Terminal do Frontend**
```bash
cd frontend
npm ci
npm run dev
```

- Acesse `http://localhost:5173` para entrar na War Room.
- A documentação interativa da API do backend (Swagger UI) fica disponível em `http://localhost:8000/docs`.
- O WebSocket atualiza a interface após ações como reconhecer um incidente, mesmo com o relógio pausado.

---

## Migrações de Banco de Dados

A evolução do banco de dados é automatizada via Alembic:
- A cada inicialização do backend, `app/main.py` executa `alembic upgrade head` antes de iniciar o motor de simulação.
- Caso modifique um modelo SQLAlchemy, crie uma nova revisão de migração antes de reiniciar:
  ```bash
  cd backend
  alembic revision --autogenerate -m "descreva a alteração de schema"
  ```
- Em caso de erro de migração, preserve o banco e faça uma cópia antes de qualquer tentativa de reparo. Confira o caminho, as permissões e a revisão do Alembic.

---

## Testes e Controle de Qualidade

A [revisão integrada de 22/12/2026](./audits/reports/implementacoes/Q01/README.md) cobre os dez jogos de suporte e operações, as três aulas da Academia, carreira, desafio diário e o jogo clássico. A [auditoria dos menus](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md) registra o redesenho de 23/12 e a validação das correções de 26/12. A [galeria](./docs/screenshots/README.md) reúne 96 cenas em português e inglês.

| Verificação local | Resultado |
| --- | --- |
| Backend | Em 26/12, os 449 testes passaram com 90,76% de cobertura. Ruff e verificação das dependências aprovados |
| Frontend | Em 26/12, os 1.006 testes de 106 arquivos passaram, com 88,54% de cobertura de linhas e 82,15% de ramos. TypeScript, ESLint e build aprovados |
| Playwright | Em 26/12, os 65 testes funcionais passaram em uma execução local sem retentativas com o intervalo da integração contínua. A rodada inclui os 7 novos casos de menus. Os 3 testes da PWA compilada também passaram. Veja as [rodadas e evidências](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#11-december-26-follow-up) |
| Hospedagem | Em 26/12, duas contas de teste no Docker local acessaram o jogo por HTTPS e WSS. As partidas, carreiras, tentativas diárias, relatórios e salvamentos ficaram separados |
| Recuperação | Em 22/12, a [revisão integrada](./audits/reports/implementacoes/Q01/README.md) confirmou a restauração em outro projeto Docker, a integridade dos dois bancos e a retomada em pausa do clássico e da Central |

As cinco verificações de [CI do commit `5711a57`](https://github.com/christiansousadev/simulator-crisis/actions/runs/50289944547) pertencem à [versão de 18/12](./audits/reports/HOSTED_RELEASE_2026-12-18.md). A revisão de 22/12 foi local. Domínio público, certificado e capacidade sob carga dependem do ambiente de destino.

### Repetir os testes

```bash
# Backend — a partir de backend/ com ambiente virtual ativo
ruff check .                                        # Análise estática e linting
pytest tests/ -v                                     # Suíte de testes unitários e de integração
pytest tests/ --cov=app --cov-report=term-missing    # Análise de cobertura de testes

# Frontend — a partir de frontend/
npm run lint           # Análise estática com ESLint
npx tsc --noEmit       # Verificação de tipos TypeScript
npm test               # Suíte de testes unitários com Vitest
npm run test:coverage  # Cobertura de testes unitários
npm run build          # Build do pacote de produção

# Em frontend/ com o ambiente virtual do backend instalado
npx playwright install chromium
npm run test:production
npm run test:e2e       # Suíte Playwright E2E contra servidores reais e WebSocket

# Na raiz, com GNU Make e um shell POSIX
make check             # lint, tipos, cobertura, build, E2E e PWA
```

O [fluxo de CI](./.github/workflows/ci.yml) roda em pull requests e pushes para `main`, `master` e `feature/**`. A validação do ambiente hospedado usa duas contas descartáveis. A captura de evidências visuais é opcional e usa `CAPTURE_EVIDENCE=1`. Veja [como executar as suítes](./docs/TESTING.md).

### Benchmarks de desempenho

```bash
cd frontend
npm run bench                                   # 18 cenários × 2 execuções, GPU real, bundle de produção, nível automático
npm run bench -- --scenarios staff-8,night --runs 3 --tier low
npm run bench:software                          # SwiftShader (sem GPU) para comparação
npm run bench -- --scenarios staff-8 --runs 1 --profile   # + pontos quentes do perfil de CPU
```

O script sobe seu próprio backend descartável e um preview de produção em portas aleatórias e grava JSON + Markdown em
`audits/reports/visual-polish-and-living-office/bench/`. Veja [`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md).

As portas de teste padrão são 25179 e 28031. A suíte usa SQLite e relatórios temporários. `capture-screenshots` gera as cenas clássicas da raiz. Para os jogos de suporte e o acesso por convite, consulte o [guia de captura](./docs/TESTING.md) antes de usar `UPDATE_SCREENSHOTS=1`.

---

## Principais Endpoints da API

**Modo local.** O OpenAPI de `app.main` lista **44 operações REST em 43 caminhos** distribuídos por 16 roteadores de domínio. São 22 operações GET, 21 POST e uma PUT. A telemetria usa um WebSocket separado. Consulte o Swagger em `http://localhost:8000/docs`.

**Modo hospedado.** O navegador usa `POST /auth/login`, `GET /auth/session` e `POST /auth/logout`. A sessão autenticada fornece o identificador `binding`. Os caminhos da tabela recebem o prefixo `/play/{binding}`, inclusive `/play/{binding}/ws/telemetry`. O proxy mantém o Swagger e as rotas diretas de jogo privados.

| Roteador | Caminho Base | Descrição |
|---|---|---|
| Sessões | `/api/session/*`, `/api/health`, `/api/difficulty/presets` | Ciclo de vida da simulação (iniciar/pausar/resetar), velocidade e snapshots de estado |
| Partidas | `/api/saves`, `/api/saves/{slot}`, `/api/saves/{slot}/load` | Listar, salvar e retomar partidas |
| Serviços | `/api/services`, `/api/services/{service_id}/throttle` | Monitorar serviços e limitar tráfego em emergências |
| Incidentes | `/api/incidents/*` | Consultar incidentes, reconhecer alertas, investigar logs e atualizar a página de status |
| Mitigações | `/api/mitigations/*` | Catálogo e execução de runbooks de remediação |
| Auditorias | `/api/audits/*` | Histórico de auditoria, relatórios em Markdown e PDF e entrevistas com o auditor |
| Upgrades | `/api/upgrades/*` | Melhorias da tech tree em Observabilidade, Resiliência e Instalações |
| Dilemas | `/api/dilemmas/*` | Propostas e resolução de dilemas do Change Advisory Board (CAB) |
| Equipe | `/api/staff/*` | Contratação de engenheiros, competências e rotação de turnos |
| Cenários | `/api/scenarios/*` | Catálogo de cenários roteirizados, estado ativo e criador de cenários customizados |
| Hardware legado | `GET /api/infrastructure/catalog` | Catálogo de consulta para partidas antigas |
| Conquistas | `/api/achievements/*` | Catálogo e validação de conquistas operacionais |
| Cosméticos | `/api/cosmetics/*` | Catálogo de cosméticos visuais do escritório e compras por prestígio |
| Carreira | `/api/career/*` | Hall da Fama, resumo de carreira, recordes pessoais e recomendação de desafio |
| Tutorial | `/api/tutorial/incident` | Cria um incidente de treino determinístico para o tutorial interativo |
| Jogos de suporte | `GET /api/modes`, `POST /api/modes/start`, `POST /api/support/commands`, `GET /api/support/records` | Catálogo de jogos, início idempotente (em pausa), toda decisão de suporte com recibo e revisão, histórico de partidas concluídas |
| Telemetria | `/ws/telemetry` | Canal WebSocket em tempo real para transmissão de ticks e telemetria |

---

## Documentação Técnica de Referência

- [Revisão integrada de 22/12](./audits/reports/implementacoes/Q01/README.md) · [Hospedagem e recuperação](./docs/HOSPEDAGEM.md) · [Auditoria de 18/12/2026](./audits/reports/HOSTED_RELEASE_2026-12-18.md)
- [ARCHITECTURE.md](./ARCHITECTURE.md) (em inglês) — Arquitetura de sistemas, fórmulas matemáticas e modelos de dados.
- [`docs/art-direction/`](./docs/art-direction/) — Direção de arte e contrato de escala, ADR da arquitetura gráfica, sistema de animação dos personagens, origem dos assets.
- [`audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md`](./audits/reports/VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md) — Segunda evolução visual: escritório vivo, animação orgânica, correções de câmera e HUD, desempenho e benchmarks.
- [`docs/PERFORMANCE.md`](./docs/PERFORMANCE.md), [`docs/AUDIO.md`](./docs/AUDIO.md), [`docs/TESTING.md`](./docs/TESTING.md) — Benchmarks e níveis gráficos, barramentos e API de áudio, suítes e contratos de teste.
- [`audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md`](./audits/reports/VISUAL_REBUILD_2026-12_AUDIT.md) — Auditoria da reconstrução visual: diagnóstico, decisões, antes/depois, medições de desempenho, testes, limitações.
- [`audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md`](./audits/docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md) — Fluxo de dados e protocolo WebSocket do motor.
- [`audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md`](./audits/docs/02_MATHEMATICAL_ENGINE_AND_SLA_SPECIFICATION.md) — Janela móvel de SLA, fórmulas de MTTA/MTTR e economia.
- [`audits/docs/03_GOVERNANCE_AND_COMPLIANCE_CONTROLS.md`](./audits/docs/03_GOVERNANCE_AND_COMPLIANCE_CONTROLS.md) — Auditoria, conformidade SOX-404 / SOC2 e segurança do auditor IA.
- [`audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md`](./audits/docs/04_RUNBOOK_CATALOG_AND_MITIGATION_MATRIX.md) — Catálogo de runbooks e matriz de efeitos de mitigação.
- [`audits/docs/05_POST_MORTEM_STANDARD_OPERATING_PROCEDURE.md`](./audits/docs/05_POST_MORTEM_STANDARD_OPERATING_PROCEDURE.md) — Procedimento padrão de post-mortem, dossiês e checksums em PDF.
- [Auditoria dos menus](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md) — Comparações visuais, atalhos de teclado, foco, movimento reduzido e [testes em telas pequenas](./audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#11-december-26-follow-up).

---

## Estrutura do Repositório

```
simulator-crisis/
├── backend/            Servidor FastAPI: motor, modelos, schemas, roteadores api/v1, migrações alembic e testes
├── frontend/           Dashboard em React + Vite + TypeScript, i18n (en/pt-BR/es), testes Vitest e Playwright e2e
├── audits/             Auditorias dos jogos, evidências de testes, documentação do motor e relatórios de post-mortem
├── docs/               Guias, hospedagem e galeria bilíngue em screenshots/
├── deploy/Caddyfile    Proxy HTTPS e WSS
├── docker-compose.yml  Instalação local
├── compose.hosted.yml  Hospedagem por convite
├── .github/            GitHub Actions, Dependabot e modelos de issues
├── LICENSE             Licença MIT
├── SECURITY.md         Política de segurança e relato de vulnerabilidades
├── CHANGELOG.md        Histórico de versões e notas de lançamento
├── ARCHITECTURE.md     Blueprint completo do sistema e especificações técnicas
└── README.md           Apresentação geral (Inglês) / README.pt-BR.md (Português)
```

---

## Evolução Sistêmica

- **Carga circadiana:** as horas simuladas definem um fator de tráfego (1,5x nos picos de almoço e noite, 0,4x de madrugada) que escala o impacto no SLA, a chance de falha e a sobretaxa de incidentes.
- **Sala de guerra:** um feed de stakeholders (CEO, suporte, jurídico, conselho) cobra você em incidentes graves; publique atualizações honestas na status page ou perca reputação por anunciar um progresso que não aconteceu.
- **Níveis de engenheiros:** especialistas ganham XP com resoluções limpas e compatíveis e ficam melhores e mais calmos.
- **Atalhos táticos:** o menu radial do rack oferece reconhecimento imediato e limitação de tráfego de emergência.
- **Visões e layout:** grafo de dependências dos serviços, dock dividido com abas fixadas e terminal de logs acoplável; a barra superior mantém todo medidor crítico visível até 1280 px.
- **Academia de Voo SRE:** quatro módulos de tutorial independentes, glossário pesquisável e a visão causal "por que falhou" no post-mortem.
- **Lacunas de auditoria fechadas:** o reset de sessão agora arquiva e verifica por checksum o ledger descartado e registra `SESSION_ARCHIVED_AND_PURGED`; o auditor de IA tem modo offline determinístico.
- **Sensação de jogo:** varredura de alerta vermelho no piso, engenheiros correndo com laptops, executivos em pânico, pulsos de dados nos cabos, faíscas e fumaça nos racks, bus master com EQ e limitador, ambiência de datacenter e gestos de pinça/arrastar no escritório.

## Limitações Conhecidas

- **Hospedagem.** O servidor usa um único worker, sem replicação ou troca automática em caso de falha. Cada conta aceita uma sessão por vez, com duração máxima de oito horas. O operador entrega e substitui as chaves.
- **Persistência.** O SQLite fica no servidor. No modo local, os perfis compartilham o banco. Na hospedagem, cada conta tem um banco próprio. Faça backup antes de atualizar. O motor isola snapshots de versões incompatíveis e a interface não oferece reparo manual.
- **Uso offline.** A PWA mantém a interface em cache. A partida e a telemetria dependem da conexão com o backend.
- **Jogos de suporte.** Os dez jogos, a carreira até CTO e o desafio diário estão jogáveis. O desafio diário mostra apenas "meus resultados": uma classificação compartilhada entre contas hospedadas exige adesão expressa e não faz parte desta versão. Veja a [auditoria do desafio diário](./audits/reports/implementacoes/M12/README.md).
- **Áudio.** Os volumes individuais ainda precisam de uma revisão de mixagem por escuta.

---

## Contribuindo

Relatos de problemas e sugestões são bem-vindos através de [GitHub Issues](https://github.com/christiansousadev/simulator-crisis/issues). Antes de submeter um pull request, assegure-se de que todos os testes, linter e checagem de tipos passem localmente conforme descrito na seção [Testes e Controle de Qualidade](#testes-e-controle-de-qualidade).

## Segurança

Consulte [SECURITY.md](./SECURITY.md) para detalhes sobre a postura de segurança, modelo de ameaças e como reportar vulnerabilidades.

## Licença

[MIT](./LICENSE) © Christian Sousa
