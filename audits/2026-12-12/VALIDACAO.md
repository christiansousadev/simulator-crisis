# IncidentZero · Revalidação de 12 de dezembro de 2026

[Diagnóstico anterior](README.md) · [Inventário](DOCUMENTOS.md) · [Sondas](verificar.py) · [Resultados em JSONL](revalidacao.jsonl) · [Galeria bilíngue](../../docs/screenshots/README.md)

## Resultado

O jogo inicia em pausa. No primeiro acesso, **Iniciar operação** abre o modo livre. **Novo jogo** oferece seis missões com objetivos, requisitos de desbloqueio e três níveis de dificuldade. Uma empresa local mantém seu histórico e três salvamentos nomeados. O servidor opera uma partida compartilhada por vez. Ao escolher outra empresa, o identificador da operação em andamento permanece o mesmo até iniciar ou carregar outra partida.

As quatro suítes somaram **693 testes aprovados**. A versão foi testada em Windows com Python 3.12, Node 22, Chromium do Playwright e contêineres Linux. O backend e o navegador usaram bancos descartáveis. A sentinela de integridade permaneceu no tick 42 com uma ocorrência aberta e o mesmo SHA-256 após o teste avulso.

| Verificação | Resultado local |
| --- | --- |
| Ruff e pytest | 158 testes aprovados. Cobertura de 82,61% das instruções do backend |
| ESLint, TypeScript e Vite | Compilação concluída. PWA com 37 entradas de pré-cache |
| Vitest | 508 testes aprovados em 65 arquivos. Cobertura de 63,82% das linhas, 82,95% das ramificações e 51,64% das funções |
| Playwright em desenvolvimento | 25 testes aprovados, incluindo redimensionamento em dois idiomas, troca de empresa, campanha, salvamento, navegação, recuperação de incidente e galeria |
| Playwright em produção | 2 testes aprovados, incluindo consulta de atualização do service worker, menu offline e movimento no pacote compilado |
| Docker | Configuração Compose validada e imagens construídas. Relatório gerado na imagem de API sem volumes. Nginx validado e respostas HTTP verificadas em `/`, `/live-ops`, `/sw.js` e `/manifest.webmanifest` |
| Auditoria | 36 observações em JSONL, com 60 partidas automatizadas e três campanhas adicionais com persistência por comando |
| Galeria | 16 telas em português e 16 em inglês. Todas em 1600 × 1000 |

## Movimento e apresentação

A marcha usa a distância percorrida para sincronizar o apoio dos pés, a flexão dos joelhos, os braços, o tronco e a sombra. A aceleração e a frenagem ocorrem no percurso. Os gestos continuam associados à atividade e ao objeto em uso. Durante uma crise, a equipe distribui os postos de atendimento. A reserva de destinos diminui aglomerações. Personagens ainda podem se cruzar em um corredor.

A patrulha foi observada em coordenadas locais do ator, isolando a movimentação da câmera. Em uma execução do [teste de produção](../../frontend/production/shell.spec.ts), oito segundos geraram 245 amostras de quadro, 92 posições e 92 geometrias da perna esquerda. Em quatro segundos com a preferência de movimento reduzido, 242 amostras registraram uma posição e uma pose. O intervalo mediano entre amostras foi de 32 ms com animação e 17 ms com a preferência reduzida. O percentil 95 foi de 46 e 18 ms, respectivamente. A medição ocorreu em Chromium sem janela, com o pacote de produção e sem compilação concorrente. Ela comprova variação das poses. A taxa de quadros em uma GPU de jogo precisa de medição em hardware dedicado.

A barra superior foi redimensionada no navegador em português e inglês, com a simulação pausada. Os testes medem as larguras de 1280, 1366, 1400, 1440, 1536, 1600, 1720, 1800, 1920 e 2160 pixels, voltando a 1440 no fim. Verificam o espaço ocupado pelos três grupos e a separação entre eles. Dívida, moral e reputação ficam no menu de indicadores abaixo de 2160 pixels. Em telas mais largas aparecem na própria barra.

A galeria inclui [abertura](../../docs/screenshots/title-screen-pt.png), [campanha](../../docs/screenshots/campaign-pt.png), [escritório](../../docs/screenshots/office-hud-pt.png), [diagnóstico do incidente](../../docs/screenshots/incident-detail-pt.png), [intervenções](../../docs/screenshots/mitigations-panel-pt.png), [salvamento](../../docs/screenshots/saved-games-pt.png) e [resultado](../../docs/screenshots/post-match-debrief-pt.png). O roteiro espera a presença de cada painel. A captura da sala de crise exige uma mensagem recebida e uma opção de resposta disponível. Um serviço em falha é selecionado antes das intervenções. A análise causal vem de um incidente resolvido e a tela final vem de uma missão personalizada concluída pelo motor.

## Dificuldade e economia

O modo livre dura pelo menos 720 horas simuladas para a vitória e exige SLA de 99% ou superior. O contrato rende US$ 400 por hora, com bônus de US$ 75 a partir de 99,9% de SLA. O gasto-base é US$ 650. O risco progride por 360 horas, de 65% a 115% do fator escolhido. A taxa de base por serviço é 0,001 no modo livre e 0,015 nos cenários. Dívida, dependências e regras das missões continuam afetando os incidentes.

| Dificuldade | Caixa inicial | Fator | Vitórias em 20 partidas | Média de incidentes resolvidos | Saldo na semente 42 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Estagiário | US$ 320.000 | 0,7× | 19 | 15,70 | US$ 250.292,50 |
| Padrão | US$ 250.000 | 1,0× | 13 | 29,45 | US$ 144.679,58 |
| Caos | US$ 180.000 | 1,4× | 5 | 44,40 | US$ 67.697,21 |

A amostra usa as sementes de 0 a 19 e agrupa os comandos em transações. A política em [play_month](../../backend/tests/test_integrity.py) espera uma hora, identifica a causa correta e escolhe uma intervenção de máxima eficácia. O primeiro dilema ocorre na hora 50. A escolha prioriza caixa, descontando 500 vezes a variação de dívida. A semente 42 executou novamente os três níveis com persistência por comando. Esses resultados mostram a separação entre os níveis sob uma estratégia fixa. Jogadores humanos podem tomar decisões diferentes.

## Rastreabilidade dos 27 achados

| ID | Correção e evidência |
| --- | --- |
| A01 | [pytest](../../backend/tests/conftest.py) configura recursos temporários antes de importar a aplicação. [Playwright](../../frontend/playwright.config.ts) recusa servidores já em uso e usa uma API com banco descartável. Sonda `sentinela` |
| A02 | A troca arquiva o resumo e checksum da operação anterior. A nova operação registra os incidentes de abertura. Sondas `arquivo` e `abertura` |
| A03 | A quarentena recebe chaves próprias. A ocorrência sobrevive ao segundo reset. Sonda `quarentena_snapshot` |
| A04 | O bloqueio de escrita e as revisões invalidam gravações atrasadas. Sonda `ordem_forcada` e teste de comando recusado |
| A05 | A transmissão percorre cópias das conexões. Há testes de saída durante a entrega e de falha do relógio |
| A06 | O WebSocket observa o estado. A propriedade é vinculada à criação ou ao início da operação. Sonda `observador` |
| A07 | O dossiê inclui a contenção de tráfego. O lançamento de US$ 2.400 coincide com o total apresentado. Sonda `dossie` |
| A08 | A entrevista local avalia as respostas posteriores à pergunta. As duas defesas controladas produziram vereditos diferentes |
| A09 | O modo livre recebe receita e bônus por SLA. As campanhas com semente 42 venceram em todos os níveis |
| M01 | A retomada mantém saúde, efeitos pagos e prazos. Sondas `retomada_deploy`, `retomada_tick_zero` e `retomada_throttle` |
| M02 | O estado inclui dilema ativo e vencimento. A reconexão recupera a decisão e remove ofertas expiradas |
| M03 | Ganho de prestígio separado do saldo. Duas vitórias curtas renderam 45 e 0 pontos. A conquista mensal permaneceu bloqueada |
| M04 | O reinício personalizado preserva configuração e nível. Sonda `replay_custom` |
| M05 | A missão de implantação abre duas ocorrências investigáveis e conserva o cumprimento das metas. Sonda `metas_deploy` |
| M06 | A contenção da missão de ransomware interrompe a propagação simulada a partir do serviço isolado |
| M07 | O limite de quatro incidentes vale para inclusões e pré-alertas. Sonda `limite_forcado` |
| M08 | A interface usa latência medida, taxa e prazo vindos do motor. Sonda `telemetria` com tarifa prevista e cobrada de US$ 156,25 |
| M09 | O inspetor acompanha o incidente por ID. A tentativa com ocorrência anterior retornou HTTP 409 e não alterou o saldo |
| M10 | A integração converte os papéis da conversa e indica o motivo da resposta local. O provedor HTTP foi simulado |
| M11 | O teste observa deslocamento real e articulação. Há uma segunda verificação com o pacote compilado |
| M12 | Uma falha de migração mantém o banco. Sonda `migracao_interrompida` |
| M13 | Scripts, Vite e portas publicadas pelo Compose usam loopback. HTTP e WebSocket validam as origens do navegador |
| M14 | Alto contraste, cores, texto e movimento chegam aos diálogos em portais. Teste `graphics preferences` |
| B01 | O Makefile chama Bash e o Dockerfile inclui o modelo de relatório. Verificação em contêiner sem montagem |
| B02 | Dependências Python fixadas, ferramentas de teste separadas, frontend compilado servido por Nginx, CI com mínimos de cobertura e verificação da PWA |
| B03 | A carreira contempla as seis missões, o modo livre e o personalizado. Ordenação por data preservada e dias completos reconciliados no encerramento |
| B04 | Guias atualizados nos dois idiomas, documentação histórica revisada e galeria com validação de conteúdo |

### Salvamento e recuperação

Os [testes de salvamento](../../backend/tests/test_saves.py) exercitam a restauração em pausa, a incompatibilidade de um slot isolado, a reversão em caso de erro tardio, a preservação das entrevistas e o isolamento das carreiras. A troca de operação ocorre em transação. Os dados de carreira permanecem externos ao ponto de retomada. A primeira conclusão de uma partida gera o registro de carreira. Uma nova carga do mesmo ponto não duplica a recompensa.

## Como reproduzir

Instale os requisitos de desenvolvimento no ambiente virtual e o Chromium conforme o [guia](../../README.pt-BR.md). Na raiz do projeto, execute em PowerShell.

```powershell
Push-Location backend
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m pytest tests -q --cov=app --cov-fail-under=74
Pop-Location
backend\.venv\Scripts\python.exe -B audits/2026-12-12/verificar.py
Push-Location frontend
npm.cmd run lint
npm.cmd run test:coverage -- --maxWorkers=2 --minWorkers=1
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:production
Pop-Location
docker compose --env-file .env.example config --quiet
```

O pacote passou pela verificação de dependências do Python, pelo analisador de sintaxe do PowerShell e por `bash -n start.sh`. Em uma execução paralela, o Chromium recebeu uma recusa de conexão do Vite ao carregar um módulo antes de exibir o menu. A configuração de teste passou a usar `127.0.0.1` de forma explícita na API, no Vite, na prévia e no navegador. A rodada final em sequência passou nos 25 testes em desenvolvimento e nos dois de produção.

O Windows restringiu a pasta compartilhada de temporários do pytest. A validação completa usou `--basetemp` com um novo diretório exclusivo. As instruções para atualizar as capturas ficam na [galeria](../../docs/screenshots/README.md).

## Limites

A operação foi validada localmente em Chromium. O cenário de uso continua sendo um operador em máquina confiável, sem autenticação. As empresas são perfis locais selecionados pelo navegador. O servidor mantém a operação compartilhada. O modo offline da PWA carrega a interface e precisa da API para jogar. O fornecedor externo da auditoria, a qualidade sonora em alto-falantes, a interação em celulares físicos e o desempenho de GPUs específicas não foram medidos. Os efeitos de áudio têm verificações automatizadas.
