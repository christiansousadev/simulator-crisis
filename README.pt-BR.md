# INCIDENTZERO: SIMULADOR DE SRE E GOVERNANÇA DE TI

![Logo do IncidentZero](./frontend/public/shield-alert.svg)

[![CI](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml/badge.svg)](https://github.com/christiansousadev/simulator-crisis/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](./LICENSE)
[![Frontend](https://img.shields.io/badge/frontend-React%2018%20%7C%20TypeScript%20%7C%20Vite-3178c6.svg)](./frontend)
[![Backend](https://img.shields.io/badge/backend-FastAPI%20%7C%20Python%203.12-009688.svg)](./backend)

**Idioma:** [🇺🇸 English](./README.md) (padrão) · 🇧🇷 **Português** (você está aqui)

> **"Silencie os alarmes. Defenda o SLA. Sobreviva à auditoria."**

IncidentZero é um jogo de estratégia e gestão tática de operações e confiabilidade de sistemas em tempo real. No papel de Head of Infrastructure / VP of Engineering, equilibre alta disponibilidade, latência, falhas em cascata de microsserviços, mitigações de runbook, acúmulo de dívida técnica, alocação de equipe em plantão e auditorias de conformidade sob fogo operacional ao vivo — tudo renderizado como um escritório isométrico dinâmico.

O loop principal de gameplay reflete o ciclo de vida real de resposta a incidentes:
**Disparo do Incidente → Detecção → Reconhecimento (MTTA) → Investigação (Log Triage) → Diagnóstico de Causa Raiz → Mitigação (Runbooks) → Consequências Operacionais → Resolução (MTTR) → Dossiê de Pós-Incidente → Auditoria de Compliance → Progressão de Carreira**.

---

## Como jogar esta versão

**Novo jogo** abre uma campanha com seis missões. O alvo indica a próxima missão liberada. Clique em um cadeado para ler os requisitos. Antes de iniciar, escolha o ritmo. Também é possível abrir o modo livre ou criar uma missão com duração, caixa, dívida e incidentes programados.

| Dificuldade | Caixa inicial | Fator de risco |
| --- | ---: | ---: |
| Estagiário | US$ 320.000 | 0,7× |
| Padrão | US$ 250.000 | 1,0× |
| Caos | US$ 180.000 | 1,4× |

Para vencer no modo livre, complete pelo menos 720 horas e alcance um SLA de 99% ou mais. Ao longo dos primeiros 15 dias o risco sobe de 65% para 115% do fator escolhido. A receita é de US$ 400 por hora, com mais US$ 75 se o SLA atingir 99,9%. O painel inferior mostra o progresso, a receita bruta e o risco. Na primeira ocorrência, reconheça o alerta, investigue os logs e selecione a ação de recuperação. Consulte o relatório no histórico depois de resolver o incidente.

Selecione a empresa no alto à direita para criar ou trocar perfis locais. O navegador guarda os nomes e os identificadores. Preserve esses dados para manter o acesso ao histórico.

**Esc → Partidas salvas** permite nomear três pontos de retomada por perfil local depois da primeira hora. Ao carregar, a simulação fica pausada. Use o controle de tempo para continuar. O saldo da carreira, as conquistas e os itens cosméticos são permanentes. Cada partida entra no ranking uma vez. Há uma única operação ativa por servidor. Uma nova operação substitui o progresso que não foi salvo.

Na barra superior, o botão com três pontos coloridos abre os indicadores de dívida, moral e reputação. Em telas a partir de 2160 pixels de largura, esses valores aparecem diretamente na barra.

Em **Configurações**, ajuste os gráficos, o tamanho do texto nos painéis, as faíscas, o tremor da câmera, o movimento reduzido e o som. A equipe usa passos ligados à distância percorrida, com apoio dos pés, viradas e gestos de trabalho. A câmera aproxima o serviço em crise e volta ao enquadramento anterior quando você fecha o detalhe.

[Auditoria e validação de 12/12/2026](audits/2026-12-12/VALIDACAO.md) · [Galeria completa](docs/screenshots/README.md)


## Capturas de Tela

![Tela inicial do IncidentZero](./docs/screenshots/title-screen-pt.png)

![A war room: escritório isométrico, HUD ao vivo e operação nominal](./docs/screenshots/office-hud-pt.png)

![Campanha e dificuldade](./docs/screenshots/campaign-pt.png)

<table>
<tr>
<td width="33%"><img src="./docs/screenshots/incident-detail-pt.png" alt="Detalhe do incidente — tri-bloco de contexto, impacto, ações e investigação"></td>
<td width="33%"><img src="./docs/screenshots/mitigations-panel-pt.png" alt="Diretivas Operacionais: catálogo de runbooks e telemetria"></td>
<td width="33%"><img src="./docs/screenshots/log-triage-pt.png" alt="Investigação e Log Triage via terminal CRT"></td>
</tr>
<tr>
<td align="center"><sub>Detalhe do Incidente (Inspetor)</sub></td>
<td align="center"><sub>Diretivas de Mitigação</sub></td>
<td align="center"><sub>Terminal CRT de Log Triage</sub></td>
</tr>
<tr>
<td width="33%"><img src="./docs/screenshots/tutorial-pt.png" alt="Tutorial interativo destacando o rack em falha"></td>
<td width="33%"><img src="./docs/screenshots/upgrades-tree-pt.png" alt="Árvore de upgrades: três ramos lado a lado"></td>
<td width="33%"><img src="./docs/screenshots/post-match-debrief-pt.png" alt="Debrief pós-partida com métricas, objetivos e carreira"></td>
</tr>
<tr>
<td align="center"><sub>Tutorial Interativo</sub></td>
<td align="center"><sub>Árvore de Upgrades</sub></td>
<td align="center"><sub>Debrief Pós-Partida</sub></td>
</tr>
<tr>
<td width="33%"><img src="./docs/screenshots/service-map-pt.png" alt="Mapa de dependências dos microsserviços"></td>
<td width="33%"><img src="./docs/screenshots/war-room-pt.png" alt="Sala de Guerra e status page pública com stakeholders"></td>
<td width="33%"><img src="./docs/screenshots/flight-academy-pt.png" alt="SRE Flight Academy: módulos de treinamento interativo"></td>
</tr>
<tr>
<td align="center"><sub>Mapa de Serviços</sub></td>
<td align="center"><sub>Sala de Guerra & Status Page</sub></td>
<td align="center"><sub>SRE Flight Academy</sub></td>
</tr>
</table>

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
- **Hall da Fama:** Painel local de carreira rastreando recordes pessoais, histórico detalhado de runs e estatísticas consolidadas.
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
- **Menus com Movimento:** Tela de título viva sobre o escritório em funcionamento, transições em varredura entre telas, debrief encenado (carimbo, métricas contando, nota, objetivos, prestígio), decisão do CAB com barra de prazo que esvazia e card de resultado, e terminal de triagem com seleção pelo teclado.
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

O IncidentZero adota **Arquitetura Autoritativa no Servidor**:
- O motor de simulação em FastAPI é a única fonte de verdade para todos os cálculos matemáticos, avaliação de janela de SLA, saldo financeiro, ciclo de vida dos incidentes e objetivos de cenário. O frontend atua como um terminal tático reativo.
- **Resiliência e Persistência de Sessão:** O estado da simulação é salvo periodicamente como snapshot atômico em SQLite. Reinicializações do backend ou recarregamentos do navegador restauram a partida em andamento sem perda de incidentes ativos, progresso de investigação, upgrades comprados, cooldowns, semente de RNG ou histórico da janela de SLA.

---

## Visão Geral da Arquitetura

- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, Lucide Icons, gerenciamento de estado Zustand, cliente WebSocket. Testado com Vitest e Playwright.
- **Backend:** Python 3.12, FastAPI, motor de ticks determinístico (1 tick = 1 hora no jogo), SQLAlchemy, SQLite, Pydantic v2. Testado com pytest.
- **Migrações de Banco de Dados:** O [Alembic](https://alembic.sqlalchemy.org/) controla o versionamento do schema e aplica migrações automaticamente na inicialização (`alembic upgrade head`).
- **Stream de Telemetria:** Canal bidirecional WebSocket (`/ws/telemetry`) transmitindo deltas de tick, estados dos racks, métricas operacionais e alertas.
- **Ledger de Compliance:** Log de auditoria somente de inserção, persistido no SQLite, rastreando 38 tipos distintos de eventos operacionais e de governança.
- **Integração com IA (Opcional):** A entrevista do auditor no post-mortem fala com qualquer endpoint chat-completions compatível com OpenAI (`LLM_API_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL_ID`). Sem chave (ou se a API estiver fora do ar), um auditor offline determinístico por regras responde no lugar, identificado como "Auditor offline por regras" na interface, com os mesmos tetos de veredito.

Consulte o [ARCHITECTURE.md](./ARCHITECTURE.md) (em inglês) para diagramas técnicos completos, fórmulas matemáticas e schemas do banco de dados.

---

## Início Rápido

### Hospedagem por convite

Cada conta tem uma partida, carreira, relatórios e três slots próprios. O [guia de publicação e recuperação](./docs/HOSPEDAGEM.md) usa HTTPS e WSS pelo Caddy. A instalação local abaixo continua restrita a uma máquina de confiança. Para desenvolver, use Node 24.15+ da linha 24 e Python 3.12.

### Opção A — Scripts de Inicialização Automática

```bash
# Windows PowerShell
.\start.ps1

# macOS / Linux / Git Bash
bash start.sh
```

Ambos os scripts verificam os pré-requisitos, criam o ambiente virtual do backend, instalam as dependências de Python e Node e iniciam simultaneamente os servidores de desenvolvimento do FastAPI e do Vite. Se a porta 8000 estiver ocupada, o backend passa automaticamente para a 8010 e o frontend é apontado para ela; os scripts exibem as URLs da API e da interface ao iniciar (`bash start.sh <porta_backend> <porta_frontend>` / `.\start.ps1 -Port <n> -FrontendPort <n>` escolhem as portas explicitamente).

### Opção B — Docker Compose

```bash
docker compose up --build
```

A interface fica em `http://localhost:5173` e a API em `http://localhost:8000`. O save SQLite fica no volume nomeado `backend-data` (`/app/data/incidentzero.db`), então sobrevive a `docker compose down` e a rebuilds do container (`docker compose down -v` apaga tudo). Os relatórios e entrevistas de post-mortem são gravados na pasta `./audits/` montada do host. O backend expõe um healthcheck em `/api/health` e o container do frontend só sobe depois que ele estiver saudável.

### Opção C — Manual (Dois Terminais)

**Terminal do Backend**
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\activate        # Windows
# source .venv/bin/activate     # Linux / macOS
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8000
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
- Todo comando REST que muda o estado também empurra um quadro novo de telemetria pelo WebSocket, então a tela atualiza na hora mesmo com o jogo pausado.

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

# Verificações locais a partir da raiz
make check             # lint + tsc + testes unitários + build + e2e (também: make lint | test | build | e2e)
```

A suíte Playwright (`frontend/e2e/`) valida os fluxos reais da interface contra instâncias ativas do backend e WebSocket sem uso de mocks. O pipeline de CI valida linting, testes unitários, checagem de tipos e testes end-to-end a cada pull request (`.github/workflows/ci.yml`).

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

A suíte usa SQLite e relatórios temporários. As portas padrão são 25179 e 28031. Defina `UPDATE_SCREENSHOTS=1` antes de executar `npm run test:e2e -- capture-screenshots` para publicar as 32 capturas no repositório. A execução normal grava apenas nos resultados do Playwright.

---

## Principais Endpoints da API

O backend disponibiliza 42 endpoints REST em 15 roteadores de domínio, além do canal WebSocket. A documentação interativa pode ser explorada em `http://localhost:8000/docs`.

| Roteador | Caminho Base | Descrição |
|---|---|---|
| Sessões | `/api/session/*`, `/api/health` | Ciclo de vida da simulação (iniciar/pausar/resetar), velocidade e snapshots de estado |
| Partidas | `/api/saves` | Listar, salvar e retomar três partidas por perfil |
| Serviços | `/api/services` | Topologia da malha de microsserviços e métricas de integridade |
| Incidentes | `/api/incidents/*` | Stream de incidentes ativos, reconhecimento, investigação e log triage |
| Mitigações | `/api/mitigations/*` | Catálogo e execução de runbooks de remediação |
| Auditorias | `/api/audits/*` | Ledger de compliance, post-mortems em Markdown/PDF e entrevista com auditor IA |
| Upgrades | `/api/upgrades/*` | Melhorias da tech tree em Observabilidade, Resiliência e Instalações |
| Dilemmas | `/api/dilemmas/*` | Propostas e resolução de dilemas do Change Advisory Board (CAB) |
| Equipe | `/api/staff/*` | Contratação de engenheiros, competências e rotação de turnos |
| Cenários | `/api/scenarios/*` | Catálogo de cenários roteirizados, estado ativo e criador de cenários customizados |
| Hardware legado | `GET /api/infrastructure/catalog` | Catálogo de consulta para partidas antigas |
| Conquistas | `/api/achievements/*` | Catálogo e validação de conquistas operacionais |
| Cosméticos | `/api/cosmetics/*` | Catálogo de cosméticos visuais do escritório e compras por prestígio |
| Carreira | `/api/career/*` | Hall da Fama, resumo de carreira, recordes pessoais e recomendação de desafio |
| Tutorial | `/api/tutorial/incident` | Cria um incidente de treino determinístico para o tutorial interativo |
| Telemetria | `/ws/telemetry` | Canal WebSocket em tempo real para transmissão de ticks e telemetria |

---

## Documentação Técnica de Referência

Para especificações detalhadas de engenharia e blueprints de arquitetura, consulte:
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
- [`audits/docs/implementations/10_UX_INTERACTION_AND_MOTION_LAYER_SPEC.md`](./audits/docs/implementations/10_UX_INTERACTION_AND_MOTION_LAYER_SPEC.md) (em inglês) — Camada de interação e movimento da UX: tokens, movimento reduzido, regras de diálogo/foco, HUD, tutorial, áudio, carregamento de i18n, contratos de teste e limitações conhecidas.

---

## Estrutura do Repositório

```
simulator-crisis/
├── backend/            Servidor FastAPI: motor, modelos, schemas, roteadores api/v1, migrações alembic e testes
├── frontend/           Dashboard em React + Vite + TypeScript, i18n (en/pt-BR/es), testes Vitest e Playwright e2e
├── audits/             Templates de post-mortem, relatórios gerados e especificações técnicas (audits/docs/)
├── docs/screenshots/   Capturas de tela oficiais da war room
├── .github/            Workflows do GitHub Actions para CI/CD, Dependabot e templates de issue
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

- **Hospedagem por convite** [`compose.hosted.yml`](./compose.hosted.yml) · [Auditoria / Audit](./audits/reports/HOSTED_RELEASE_2026-12-18.md)
- **Escopo Local de Persistência:** Os registros de carreira, conquistas e o Hall da Fama são armazenados localmente na instância do banco SQLite.
- **Tratamento de Snapshots Incompatíveis:** Snapshots de sessões corrompidos ou estruturalmente incompatíveis de versões antigas são movidos automaticamente para quarentena sem interface de reparo manual.

---

## Contribuindo

Relatos de problemas e sugestões são bem-vindos através de [GitHub Issues](https://github.com/christiansousadev/simulator-crisis/issues). Antes de submeter um pull request, assegure-se de que todos os testes, linter e checagem de tipos passem localmente conforme descrito na seção [Testes e Controle de Qualidade](#testes-e-controle-de-qualidade).

## Segurança

Consulte [SECURITY.md](./SECURITY.md) para detalhes sobre a postura de segurança, modelo de ameaças e como reportar vulnerabilidades.

## Licença

[MIT](./LICENSE) © Christian Sousa
