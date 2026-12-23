# Q01 · Revisão integrada de IncidentZero

[Índice](../README.md) · [Testes de navegador](e2e.md) · [Capturas de operações](recapturas.md) · [Galeria](../../../../docs/screenshots/README.md)

## Identificação e escopo

Em 22/12/2026, a equipe revisou a árvore local do branch `feature/living-office-and-professional-polish` a partir de `0e98af6`, incluindo capturas parciais da tentativa anterior. O escopo inclui as bases B01–B05, dez jogos de suporte, carreira, desafio diário, Academia, seis missões clássicas, modo livre e personalizados. A última conferência incluiu a árvore de trabalho sobre `5b3bbba`. Os commits locais de `8b8abd2` até `5b3bbba` foram criados por outra execução durante a revisão. A validação incluiu as alterações locais que ainda aguardavam commit naquela data. Os quatro relatórios de operações e Sobrevivência, as 40 imagens e os quatro vídeos foram conferidos contra o commit `824fe3f`. A sala vem pronta, com cinco racks. A revisão manteve a planta e o acesso pelo catálogo.

Windows 11, Python 3.12.5 de `backend/.venv`, Node 24.24.0 e npm 11.21.3 temporários, Playwright 1.63.0 e Chromium. Todos os ensaios usaram bancos e perfis descartáveis. A pilha de homologação escutou apenas em loopback. O Node instalado no sistema foi preservado.

## Critérios de aceite e correções

| Área | Verificação |
| --- | --- |
| [B01](../B01/README.md) | A migração `d4e5f6a7b8c9` preserva recibos além da janela de 400 comandos. Restaurar um slot invalida revisões da linha descartada. Uma requisição repetida reproduz o recibo sem repetir a despesa. A migração não recupera recibos que uma versão anterior já tinha descartado. |
| [B02](../B02/README.md) | Trabalho coletivo dividido sem multiplicar o tempo ativo. A equipe mostra volume por hora de serviço e a amostra de fechamentos dentro do prazo sem reabertura. Um save antigo inicia a medição individual ao ser retomado. |
| [B03](../B03/README.md) e [B04](../B04/README.md) | A fila permite abrir uma investigação, desfazer o vínculo e escolher destinatários da resposta. Os doze imprevistos são distribuídos conforme as capacidades do modo. A Central usa oito, a visita presencial usa dois e as operações de provedor e de contratos usam um cada. Ativação opcional no treino avulso. |
| [B05](../B05/README.md) e [M13](../M13/README.md) | O catálogo contém dez modalidades, três aulas e a entrada do clássico. Carreira e desafio são ações separadas. Trocar de partida exige confirmação. A tentativa oficial tem aviso específico de perda. |
| [M01](../M01/README.md), [M02](../M02/README.md), [M03](../M03/README.md) e [M04](../M04/README.md) | Revalidação de triagem, comunicação, hipóteses, evidências, rotas, reservas de estoque, troca de turno e plantão. O técnico precisa estar disponível e a confirmação continua individual. A Academia distingue investigações pelo ID no resumo. |
| [M05](../M05/README.md) e [M07](../M07/README.md) | A previsão considera admissões, ausências, mudança de diária e próximo turno. O contrato tem prévia, custo, confirmação e vigência. A visita à recepção e a ligação de encerramento usam a decisão confirmada. A carta de risco oferece crédito ou contato prioritário, com uma única consequência por escolha. |
| [M06](../M06/README.md) | A leitura regional usa a falha programada. O reteste confere dependências restantes e o cálculo de impacto desconta assinantes sobrepostos. |
| [M08](../M08/README.md), [M09](../M09/README.md) e [M10](../M10/README.md) | O histórico usa o placar e os desempates definidos pelo modo. Separa versões, dificuldade, roteiro, semente e resultado quando aplicáveis. A tela de derrota da Sobrevivência informa o recorde anterior ou a ausência de amostra. O relógio exibe o período corrente e a transferência conserva tarefas. |
| [M11](../M11/README.md) e [M12](../M12/README.md) | A carreira mantém recibos por partida e a promoção ocorre uma vez. A tentativa oficial é reservada por jogador e edição. Vários treinos não apagam o resultado oficial. O jogo protege contra recuo da tentativa por um slot manual. |

### Balanceamento e reprodução

As tabelas por dificuldade e as estratégias de vitória e derrota estão nos relatórios individuais acima. A revisão reproduziu 4.504 decisões dos seis roteiros de operações e sobrevivência. Os marcos incluem R$ 8.120 no dia 20 de Gestão, 18.020 assinante-minutos no Provedor padrão e 20.020 no caos, lucro de R$ 126.250 no dia 40 da Empresa, 1.488 pontos na aposentadoria e lotação no tick 97 em Sobrevivência. A carreira de referência chegou a CTO com 11 vitórias e 1.150 XP. Esses valores descrevem sementes e estratégias específicas. Uma campanha completa de 40 dias tem 3.840 ticks.

## Execuções

Os comandos, versões mínimas, critérios de cobertura e variáveis de captura estão no [guia de testes](../../../../docs/TESTING.md). A execução local usa lotes sequenciais com um worker por servidor. A [CI](../../../../.github/workflows/ci.yml) distribui os arquivos entre quatro bancos isolados. O resultado remoto de dezembro de 2026 pertence à revisão antiga indicada nos READMEs.

### Resultados locais de 22/12/2026

| Verificação | Resultado |
| --- | --- |
| Backend | 449 testes aprovados, cobertura de 90,76% para o mínimo de 74%. Ruff e verificação de dependências aprovados. |
| Frontend em cópia isolada | 955 testes em 101 arquivos. Cobertura de 86,07% das instruções, 81,44% dos ramos, 80,33% das funções e 87,64% das linhas. |
| Frontend na árvore de trabalho | Repetição com um worker em 240,40 s. Os mesmos 955 testes passaram. Cobertura de 85,95% das instruções, 81,33% dos ramos, 80,22% das funções e 87,53% das linhas. |
| Compilação e dependências | TypeScript e ESLint aprovados. A auditoria do npm indicou zero vulnerabilidades. O Vite avisou sobre pacotes acima de 500 kB após minificação. |
| Chromium | 112 casos distintos em 36 arquivos, com repetição dos casos que falharam. Os dois cenários da versão compilada foram executados à parte e passaram. |
| Homologação local | Duas contas isoladas em Docker com HTTPS e WSS. Verificação de integridade e restauração aprovadas após corrigir a sequência de teste do desafio diário. |

O primeiro conjunto com 881 testes cobria 73,33% dos ramos. Os 74 testes adicionais exercitam decisões, filas e indicadores, investigação, visitas, crise, noite, operações, Sobrevivência, promoção e placar. Os limites da CI foram mantidos em 78% dos ramos, 57% das instruções e linhas e 47% das funções. Os testes incluíram alterações ainda em desenvolvimento na mesma árvore. A avaliação abrange as fontes locais usadas nos ensaios. Os commits de capturas, correções e relatórios, sozinhos, não reproduzem o restante dessas alterações.

### Navegador e distribuição compilada

A [conferência por arquivo](e2e.md) identificou 112 casos distintos em 36 arquivos. Os 112 passaram nos lotes locais, incluindo os sete opcionais. Houve correções e repetições entre lotes. A [recaptura](recapturas.md) descreve a correção do foco no catálogo, a ficha, a tradução de atrasos e os dois testes adicionais da PWA em produção local. A distribuição compilada gerou 46 entradas no precache.

A segunda conferência do pacote compilado demonstrou atualização do service worker e reabertura da interface offline. O servidor continua necessário para uma partida. A sonda da patrulha encontrou 29 posições e 56 poses em 66 amostras, com caminhada e corrida. Em movimento reduzido, a patrulha permaneceu numa única posição e pose, sem deslocamento. A [captura da equipe em movimento reduzido](evidencias/reduced-motion-team.png) registra o chamado T-002 com a responsável, o período de medição e a indicação de amostra insuficiente no início do turno. Os números de poses descrevem esta execução, sem estabelecer uma taxa mínima de quadros.

### Hospedagem e recuperação

A pilha de [homologação](../../../../compose.hosted.yml) usa o ambiente de produção e um certificado de CA local. O [teste de dois navegadores](../../../../frontend/scripts/check-hosted.mjs) verificou login por convite, HTTPS e WSS, cinco racks, isolamento das partidas e relatórios, abertura dos dez jogos, repetição de comando, slots, início da carreira, tentativa oficial e logout. O teste de abertura confere o estado inicial de cada modalidade. As partidas completas são exercitadas nos testes do motor e no navegador local.

O ensaio parou a pilha de origem, copiou os dados para um segundo projeto com volume novo e executou `PRAGMA integrity_check` em ambos os bancos. Na primeira restauração, o carregamento do clássico recebeu 409 porque a tentativa diária estava em andamento. O ensaio passou a conferir `daily_no_slots`, abandonar explicitamente a tentativa de teste e validar seu histórico na conta correta. A repetição completa aprovou a retomada em pausa do clássico e da Central, incluindo primeira resposta, e a separação das carreiras. As pilhas e os volumes descartáveis foram removidos após as execuções.

### Treino avulso

Em oito ensaios com o arquivo local `frontend/e2e/capture-support-events.spec.ts`, o navegador conferiu os quatro imprevistos adicionais nos dois idiomas. Com a semente 306, uma pessoa atendeu dois chamados na mesma rota e a aba Equipe indicou a amostra de dois fechamentos. Na 303, a reserva retirou uma peça da quantidade livre. No Provedor, a decisão regional aproveitou a ocorrência do Norte. No quarto balanço da Empresa, a versão inglesa concedeu crédito e a versão brasileira priorizou o próximo contato. Ambos os fluxos impediram uma segunda escolha no mesmo balanço.

### Ocorrências da validação

- A execução anterior de campanhas longas esgotou a memória. [O servidor descartável](../../../../backend/e2e_server.py) executa os comandos e ticks do motor e prepara três slots reais por campanha e idioma. O teste carrega os slots pela API e confirma o tick. Um perfil extra guarda a decisão do supermercado. As respostas de repetição são liberadas após leitura. A partida de Provedor é reproduzida integralmente por HTTP.
- O primeiro lote clássico registrou sete falhas durante alterações com recarga automática. A configuração de navegador agora desliga a recarga no servidor de teste. A revisão visual também rejeitou uma imagem do placar de Contra o Relógio que mostrava a abertura e passou a conferir a vitória antes e depois da captura.
- Na gravação de M09, um atraso entre os pedidos de velocidade pulou uma decisão e produziu 640 pontos em vez de 840. O [teste](../../../../frontend/e2e/capture-time-attack.spec.ts) aguarda cada resposta do servidor e faz paradas nos ticks 35 e 38. O [vídeo de 23,92 s](../M09/evidencias/countdown.webm) e as capturas EN e PT-BR registraram 800 pontos por prazos, mais 40 por encerrar às 11h40.
- O teste do catálogo esperava quatro entradas de uma versão antiga. O novo teste confere os 14 identificadores e os dois atalhos. No teste que exige satisfação 100, a renderização em 5× consumia o próprio prazo. O roteiro usa a pausa durante o preenchimento e avança o relógio para a resposta e a execução da solução. O limite de SLA foi preservado.
- Duas investigações do diagnóstico tinham a mesma chave de lista. O cliente agora mostra o ID de cada investigação. O ensaio confere ambos no resultado.
- Durante uma rodada do Vitest, uma alteração simultânea mudou a tradução de atrasos de texto para função. A execução misturou os dois contratos e registrou cinco falhas. Os testes seguintes partiram dos arquivos sincronizados em uma cópia temporária. Uma primeira cópia aprovou 881 testes, mas mediu apenas 73,33% de cobertura dos ramos. A compilação da próxima cópia identificou três objetos de teste incompletos em `DispatchPanels.test.tsx` e `IncidentPanels.test.tsx`. Com os objetos preenchidos de acordo com os tipos, a suíte completa passou e a cobertura de ramos atingiu 81,44%.
- Um inventário extraído dos decoradores de `backend/app/api/v1` e comparado com a [tabela de rotas](../../../docs/01_SYSTEM_ARCHITECTURE_AND_DATA_FLOW.md) confirmou 49 operações REST e uma WebSocket, com método, caminho e função correspondentes. A autenticação de hospedagem tem três rotas próprias. O dicionário de auditoria distingue 39 eventos atuais e dois históricos.

## Evidências visuais e documentação

A [conferência dos 20 pares de operações e Sobrevivência](recapturas.md) registra a retomada da rodada interrompida, as correções da passagem de turno, as contas dos quatro balanços e os resultados dos lotes locais.

O [índice bilíngue](../../../../docs/screenshots/README.md) reúne 178 PNGs em 1600 × 1000, com 89 cenas em EN e PT-BR. Os relatórios de cada modalidade ligam regras, sementes e imagens. Nos ensaios adicionais do clássico, o conselho de mudanças abriu durante as gravações de ambiente e cobriu algumas tomadas. O [teste de captura](../../../../frontend/e2e/capture-evidence.spec.ts) agora verifica a ausência do diálogo antes da foto. Na crise, espera as injeções dos ticks 6 e 8. A gravação usa o relógio de negócios a 0,1× para fotografar as ações antes do primeiro dilema possível no tick 40. O procedimento só vale para o teste. Os quatro casos passaram na repetição em 4,6 minutos. A [recepção](evidencias/08-reception-and-street.png), a [pausa para café](evidencias/10-person-coffee.png) e a [sala de servidores em crise](evidencias/22-crisis-data-center.png) preservam a visão da cena.

Os vídeos da revisão foram inspecionados por amostragem local. A aceleração do servidor de ensaio encurta o tempo real das decisões. Os saltos de um dia a outro usam saves verificados. Os vídeos são evidência visual das ações e transições, sem representar a duração natural da campanha.

Foram revisados os guias de arquitetura, hospedagem e testes, os dois READMEs, o histórico de mudanças e os relatórios. As notas de 22/12 em `audits/docs` contextualizam as regras do clássico e as da expansão. O dicionário de auditoria distingue os novos recibos. Os procedimentos de pós-incidente, runbooks do clássico, compras e entrevista por IA conservaram o escopo original. A revisão não altera os arquivos de áudio nem o serviço de IA.

### Desempenho do escritório

O [procedimento](../../../../docs/PERFORMANCE.md) usou duas compilações de produção, primeiro [`0e98af6`](evidencias/bench-0e98af6.json) e depois a [árvore revisada](evidencias/bench-current.json). Cada cenário teve cinco repetições no Chromium, em 1600 × 1000, qualidade econômica fixa e GPU Intel UHD via Direct3D 11. Cada amostra durou oito segundos após oito de aquecimento. Os navegadores de teste anteriores estavam encerrados. A máquina não era exclusiva. O mesmo instrumento nas duas compilações mediu os adiamentos dentro da amostra e iniciou a Central ao abrir o briefing. A referência usou o interpretador Python do projeto.

Cada célula numérica indica a mediana das cinco repetições, primeiro na base e depois na revisão. Os percentis de tempo de quadro estão em milissegundos. O [resumo da versão atual](evidencias/bench-current.md) inclui os tempos de abertura, script e layout.

| Cenário | FPS | p95 | p99 | Heap JS em MB | Nós SVG | Atualizações por personagem por segundo | Custo de animação em ms | Quadros com adiamento |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Oito contratações, 18 pessoas | 42,3 → 47,4 | 50,1 → 49,9 | 83,3 → 66,7 | 31,6 → 37,8 | 10.413 → 10.426 | 9,2 → 12,6 | 3,0 → 2,8 | 335 → 379 |
| Equipe máxima, 50 pessoas | 37,3 → 37,7 | 50,1 → 50,1 | 83,4 → 83,4 | 31,6 → 54,2 | 14.966 → 14.977 | 3,3 → 3,6 | 3,1 → 2,9 | 300 → 302 |
| Central no caos a 5×, 13 pessoas | 56,5 → 57,0 | 33,3 → 33,2 | 33,4 → 33,4 | 37,8 → 31,6 | 9.709 → 9.710 | 15,2 → 15,2 | 1,3 → 1,4 | 62 → 68 |

- Não houve queda nas medianas de FPS. A primeira execução da base com 18 pessoas teve 7 FPS e permanece no arquivo bruto. As outras quatro deram 41,9 a 42,9. Na revisão a faixa foi de 39,7 a 48,3. A variação entre amostras limita a atribuição das diferenças a uma alteração específica.
- Em equipe máxima, o relógio adiou pelo menos uma atualização de pose em cada quadro nas duas versões. Ele interpola os deslocamentos. A quantidade de poses por segundo continua baixa com 50 pessoas. O p99 de 83,4 ms e a diferença entre FPS e atualizações por personagem explicam por que alguns gestos ainda podem parecer pouco fluidos. Nenhuma das três medianas chegou a 60 FPS.
- Com 50 pessoas, o heap JavaScript observado no fim de cada amostra variou de 29,8 a 51,0 MB na base e de 29,8 a 73,1 MB na revisão. A mediana subiu 22,6 MB. Os contextos são novos a cada repetição. Para determinar se há retenção persistente, seria necessário um ensaio prolongado no mesmo contexto.
- A Central executou seis comandos válidos da semente 101 e terminou cada medição no tick 9 de 96. Essa medição cobre o começo do expediente. Campanhas longas, filas saturadas e a passagem de turno foram verificadas funcionalmente em outros ensaios.

## Conferência dos arquivos

Em 22/12, antes da consolidação da documentação, a revisão de 73 documentos verificou 1.320 referências relativas, incluindo a grafia dos caminhos. Todas as imagens da galeria têm legenda no índice, par de idioma distinto e dimensões corretas. As evidências de entrega estão fora das regras de exclusão do Git. As pastas `video-tmp` contêm gravações transitórias e continuam excluídas.

O comando `git diff --check` sinalizou os finais de linha CRLF em arquivos que já usam CRLF no índice. Com `git -c core.whitespace=cr-at-eol diff --check`, a verificação da árvore e do índice passou. A conferência separada dos arquivos novos também passou após acrescentar uma quebra de linha final aos dois JSONs de desempenho.

## Conferência após a limpeza documental de 23/12/2026

A revisão do código em `9f9f5b2` manteve os relatórios de cada jogo, a galeria e o modelo de pós-incidente utilizado pelo servidor. As referências aos planos retirados passaram a apontar para os relatórios correspondentes. A conferência abrangeu 87 documentos Markdown, 1.102 referências locais e 178 imagens da galeria. Os 89 pares de idioma têm 1600 × 1000 pixels.

| Verificação local | Resultado de 23/12 |
| --- | --- |
| Backend | 449 testes aprovados, 90,76% de cobertura. Ruff e `pip check` aprovados. |
| Frontend | 955 testes em 101 arquivos. Cobertura de 86,02% das instruções, 81,39% dos ramos, 80,31% das funções e 87,60% das linhas. ESLint e compilação de produção aprovados. |
| Playwright | Os nomes e arquivos dos 112 testes de navegador e dois de produção coincidem com os registros de 22/12. Em 23/12 foi verificado o inventário. A execução das partidas, da PWA e dos ensaios Docker corresponde à rodada de 22/12. |

## Parecer

**Q01 validada localmente e na homologação Docker local.** Os lotes de regressão, a restauração e as capturas foram revalidados após as correções. Os tempos observados em Chromium sem interface gráfica, com várias tarefas concorrentes, não servem como medição de desempenho em uma máquina dedicada.

## Limites

Este relatório documenta um computador local e uma instalação Docker de teste com duas contas. Domínio, certificado público, capacidade sob carga real, recuperação no provedor de destino e execução da CI remota dependem do ambiente de publicação. O servidor continua com um worker. A revisão de 22/12 foi concluída antes do envio ao repositório remoto. Não houve deploy.
