# Q01 · Recaptura das operações e de Sobrevivência

[Revisão integrada](README.md) · [Auditorias](../README.md) · [Roteiro](../../../../implementacoes/roteiro.md) · [Protocolo](../../../../implementacoes/qualidade/validacao.md) · [Progresso](../../../../implementacoes/PROGRESSO.md) · [Galeria](../../../../docs/screenshots/README.md) · [PT-BR](../../../../README.pt-BR.md) · [English](../../../../README.md)

## Escopo da revisão de 22/12/2026

Codex · `feature/living-office-and-professional-polish` · base `0e98af6` e alterações locais posteriores. A interrupção da rodada anterior aconteceu no primeiro teste de captura. Havia alterações simultâneas na árvore durante a retomada. Os resultados abaixo identificam os lotes efetivamente conferidos. Publicação e migração de dados de jogadores ficam fora desta revisão.

Windows 11, Python 3.12.5, Node 24.24.0 portátil, npm 11.21.3, Playwright 1.63.0 e Chromium 153.0.8010.12. O navegador usa Vite e FastAPI com WebSocket real em loopback, perfis fictícios, SQLite temporário, um worker e saídas por lote. A cópia de teste exclui arquivos de ambiente e dados do usuário. Os testes de captura usam aceleração só no servidor descartável.

## Falhas encontradas e como reproduzir

| Caso | Reprodução e efeito observado | Correção e verificação |
| --- | --- | --- |
| Passagem de turno | Na reserva às 12h, a interface calculava a abertura com um campo ausente. As duas línguas exibiam `NaN:NaN`. | O servidor expõe a origem do turno e `handoff.opens_tick`. O [teste de restauração](../../../../backend/tests/test_support_survival.py) verifica a transição de fechado para aberto em 15h, 23h e 7h. |
| Contagem e barra | O texto usava o turno, mas o medidor ainda comparava o tick global com o fim da partida inteira. | [Relógio](../../../../frontend/src/components/support/SupportTopbar.tsx) e acessibilidade usam a mesma escala. Às 12h, (96 − 48) × 5 = 240 minutos e 50% da barra. Às 23h, (96 − 84) × 5 = 60 minutos e 87,5%. |
| Resultado de derrota | Com a fila em 20/16, a coluna de impacto atribuía a derrota a um P1 às 16h. | Os textos compartilhados em inglês, português e espanhol passaram a respeitar a causa indicada pelo modo. O [roteiro M10](../../../../frontend/e2e/capture-survival.spec.ts) verifica a ausência do P1 nesse colapso. |
| Fechamento mensal | O rodapé mostrava o identificador interno `erp_p1`. | O resumo e o demonstrativo usam o mesmo nome traduzido. O [roteiro de operações](../../../../frontend/e2e/capture-operations.spec.ts) verifica o texto visível. |
| Regressão clássica | O primeiro lote local teve 27 aprovações, sete falhas e quatro testes opcionais ignorados. Os rastros mostram recargas de página durante edições e respostas 500 de módulos em alteração. | A configuração de navegador desliga a atualização a quente do Vite. Os sete casos passaram após a repetição. O clique no cartão do incidente foi validado em três execuções seguidas com a área clicável medida no momento da interação. |

## Execuções e critérios de aceite

| Ambiente | Verificação | Resultado |
| --- | --- | --- |
| Backend | `python -m pip check` e `python -m ruff check . --no-cache` | Aprovados |
| Backend | `python -m pytest tests/test_support_survival.py -q -p no:cacheprovider` | 20 aprovados |
| Backend | `python -m pytest tests/ -q -p no:cacheprovider --cov=app --cov-report=term-missing --cov-fail-under=74` | 422 aprovados em 180,30 s, cobertura de 87,81%. Inclui vitória e derrota em Gestão de TI, semente 505, nos três níveis. |
| Backend | Reexecução local ampliada com os testes acrescentados à árvore de trabalho | 449 aprovados em 236,03 s e 90,76% de cobertura, conforme o registro do segundo lote |
| Frontend | `npm run lint`, `npm audit --audit-level=high` e `tsc --noEmit` | Aprovados, zero vulnerabilidades. A execução isolada exclui os rascunhos locais de `.scratch`. |
| Frontend | Vitest com cobertura V8, um worker e os limiares da CI | 955 testes em 101 arquivos. A cobertura de ramos foi de 81,44% na cópia isolada e de 81,33% na árvore de trabalho. |
| Produção | `npm run build` | Aprovado, 46 entradas no precache. O Vite avisou sobre pacotes maiores que 500 kB após minificação. |
| Chromium | `CAPTURE_TICK_SECONDS=0.5`, `CAPTURE_EVIDENCE=1` e `npm run test:e2e -- capture-operations.spec capture-survival.spec --workers=1 --trace=off` | Nove aprovados em 7,3 min. Seis capturas de operações, duas de Sobrevivência e a inspeção estreita em espanhol. |
| Docker local | [Verificação de duas contas](../../../../frontend/scripts/check-hosted.mjs) com HTTPS e WSS | Inicialização dos dez jogos, comando repetido com o mesmo recibo, slot de suporte, isolamento de carreira e diário, saída e bloqueio da sessão anterior. |
| Restauração | Mesmo script com `--restored` em uma segunda instalação descartável | Integridade aprovada. O servidor recusou carregar um slot sobre o desafio diário em andamento. Após o abandono explícito, os slots clássico e de suporte voltaram e o histórico da outra conta permaneceu vazio. |
| Chromium | [Conferência por arquivo](e2e.md) com base em `playwright test --list` | 112 títulos distintos em 36 arquivos, todos aprovados em lotes, incluindo os sete opcionais. |
| Acessibilidade | Quatro roteiros adicionais em espanhol a 1366 × 768 com movimento reduzido | M05, M06, M07 e M10 abriram pelo teclado. M10 também foi verificada em largura de 390 px. |
| Distribuição compilada | `npm run test:production -- --workers=1` | Dois aprovados em 50,3 s. Atualização do service worker, reabertura offline, movimento e imobilidade sob movimento reduzido. |

## Regressão e compatibilidade

- O catálogo tem dez modos de suporte, três lições da Academia e um seletor de Clássico e Livre. Carreira e desafio diário têm comandos próprios. O teste de teclado ainda esperava quatro cartões. A nova verificação compara os identificadores dos 14 cartões. O foco inicial agendado pelo modal podia desfazer a primeira navegação por setas e abrir o clássico. O modal agora preserva a seleção feita dentro dele. O teste confirma o retorno à Central antes de pressionar Enter.
- Um evento cronometrado interceptou o clique durante a captura da ficha. A repetição pausou a sessão durante as três resoluções, confirmou a abertura e o fechamento da ficha e abriu as configurações.
- A preparação dos saves de operações deixava a PWA em pausa no tick zero. O [ensaio de produção](../../../../frontend/playwright.production.ts) inicia em banco novo sem carregar os meses de teste. O relógio avançou e a interface reabriu offline. Na amostra da patrulha foram observadas 24 posições, com uma posição e deslocamento zero quando a preferência de movimento reduzido estava ativa.
- Na simulação de queda de internet, a indicação de um chamado vencido usava o plural. Após a correção dos três idiomas, as novas capturas indicam “1 vencido” e “1 overdue” às 9h.
- A primeira execução da Central sob carga fechou T-002 com satisfação 60 em vez de 100. O teste passou a segurar a contagem durante o preenchimento da triagem e a avançar até a resposta do usuário. A meta de 100 permaneceu intacta.
- [Migração](../../../../backend/tests/test_migrations.py), [slots](../../../../backend/tests/test_saves.py), [carreira](../../../../backend/tests/test_support_career.py), [diário](../../../../backend/tests/test_daily_challenge.py) e [isolamento](../../../../backend/tests/test_hosted.py) fazem parte do pytest completo. O teste de navegador de CTO usa a resposta registrada da carreira. O percurso de onze vitórias é reproduzido pela API.
- A primeira tentativa de recuperar o backup encontrou HTTP 409 em `/saves/1/load`. O procedimento tentava substituir a tentativa oficial de uma conta de teste. Na repetição, o roteiro validou `daily_no_slots`, a manutenção do identificador da partida e o abandono só nessa conta. Os dois slots puderam ser carregados em seguida. O teste preserva a regra de tentativa única.

## Evidências inspecionadas

O primeiro lote em `8b8abd2` reuniu 34 imagens. O conjunto final em `824fe3f` contém **40 PNGs de 1600 × 1000 e quatro gravações WebM de 1280 × 800**. Os 20 pares foram conferidos nos dois idiomas. As 44 mídias no Git foram comparadas byte a byte com as versões locais. A inspeção dos vídeos usou 12 quadros distribuídos ao longo de cada gravação. M05 dura 29,64 s, M06 dura 33,84 s, M07 dura 82,84 s e M10 dura 39,24 s. Os relatórios por modo trazem todas as cenas e os links dos vídeos. As partidas de referência usam comandos reais e salvamentos gerados pelo [servidor de teste](../../../../backend/e2e_server.py). A duração das gravações inclui aceleração e saltos entre saves.

| Modo e cenário | Inglês | Português | Conferência |
| --- | --- | --- | --- |
| [M05](../M05/README.md) · 505, dia 20 | [Month](../../../../docs/screenshots/modos/it_management/monthly-review.png) | [Fechamento](../../../../docs/screenshots/modos/it_management/monthly-review-pt.png) | R$ 24.000 − R$ 15.080 − R$ 500 − R$ 300 = R$ 8.120. SLA 251/252. |
| [M06](../M06/README.md) · 606, turno padrão | [Impact](../../../../docs/screenshots/modos/isp_support/impact-review.png) | [Impacto](../../../../docs/screenshots/modos/isp_support/impact-review-pt.png) | 1 − 18.020/(600 × 480) = 93,74% de disponibilidade. A sobreposição das 11h35 pertence ao caos. |
| [M07](../M07/README.md) · 707, dia 40 | [Statement](../../../../docs/screenshots/modos/managed_services/business-result.png) | [Demonstrativo](../../../../docs/screenshots/modos/managed_services/business-result-pt.png) | R$ 126.250 de lucro e R$ 140.250 em caixa. O vídeo distingue a recuperação do contrato da sequência sem crédito. |
| [M10](../M10/README.md) · 1010, turno 2 | [Hand-off](../../../../docs/screenshots/modos/survival/night-handoff.png) | [Passagem](../../../../docs/screenshots/modos/survival/night-handoff-pt.png) | Às 23h falta uma hora. O encerramento voluntário rende 1.488 pontos e o colapso por fila rende 640. |

Em painéis roláveis, ações secundárias podem ficar abaixo da área capturada. O cartão de escalas de M05 corta parte dos controles inferiores, e a captura de M06 mostra a contagem dos afetados antes da leitura completa do Sul. Em PT-BR alguns indicadores ainda usam ponto decimal. Este lote de capturas não mediu uma nova série de desempenho com equipe máxima.
