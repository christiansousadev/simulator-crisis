# Auditorias dos jogos de suporte e operações

[Guia em português](../../../README.pt-BR.md) · [English guide](../../../README.md) · [Galeria bilíngue](../../../docs/screenshots/README.md)

A [revisão integrada](Q01/README.md) reúne os resultados do servidor, dos navegadores e dos testes de hospedagem. A [lista de testes](Q01/e2e.md) identifica as verificações por arquivo. O [relatório de 18 de dezembro](../HOSTED_RELEASE_2026-12-18.md) documenta a versão anterior à expansão.

A [auditoria dos menus de 26/12](../PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#11-december-26-follow-up) reúne as verificações de navegação, as capturas de telas pequenas e os resultados da PWA compilada.

## Jogos e progressão

Os dez primeiros relatórios descrevem as modalidades de suporte e operações. Os três últimos cobrem a carreira, o desafio diário e o jogo clássico. Cada relatório indica as regras, os testes e as capturas da modalidade.

| Data | Relatório | Escopo verificado |
| --- | --- | --- |
| 2026-12-21 | [M01 · Central de Suporte](M01/README.md) | Turno completo nas três dificuldades, E2E e capturas EN/PT-BR |
| 2026-12-21 | [M02 · Investigação Técnica](M02/README.md) | Ondas de relatos parecidos, caso local, leitura de fontes, hipótese, procedimento do N3, recuperação, E2E, capturas e vídeo |
| 2026-12-21 | [M03 · Suporte Presencial](M03/README.md) | Visitas em fases, estoque, reposição, cancelamento, rotas reais, técnico com maleta, E2E, capturas e vídeo |
| 2026-12-22 | [M04 · Plantão Noturno](M04/README.md) | Noite das 22h às 06h com pendência herdada, onda de M02, rack de M03, sobreaviso remoto, cobertura presencial, item do fornecedor e passagem validada; E2E, capturas e vídeos |
| 2026-12-22 | [M05 · Gestão de TI](M05/README.md) | Mês de 20 dias com verba em BRL, folha, contratação, treinamento, substituto, prevenção, moral e eventos do mês; E2E e capturas |
| 2026-12-22 | [M06 · Provedor de Internet](M06/README.md) | 600 assinantes, leituras, quedas, equipe, contingência e fornecedor, reteste individual e assinante-minutos sem duplicação; E2E e capturas |
| 2026-12-22 | [M07 · Empresa de Suporte](M07/README.md) | Carteira de seis clientes, propostas, receita diária por contrato, risco, cancelamento, crédito e demonstrativos; E2E e capturas |
| 2026-12-22 | [M08 · Sala de Crise](M08/README.md) | Quedas simultâneas com líder por incidente, informes verificados, estabilidade com recaída, confirmações individuais, confiança e placar; E2E, capturas e vídeo |
| 2026-12-22 | [M09 · Contra o Relógio](M09/README.md) | Quatro ondas fixas, término antecipado, aviso dos 30 minutos e placar único conferido por velocidade; E2E, capturas e vídeo |
| 2026-12-22 | [M10 · Sobrevivência](M10/README.md) | Três equipes, ondas crescentes, crises em rodízio, reforço, sobreaviso, passagem validada, balanço que segura o relógio, encerramento e colapso; E2E, capturas e vídeo |
| 2026-12-22 | [M11 · Carreira em TI](M11/README.md) | Dez cargos de estagiário a CTO, XP por tentativa, promoções e retrospectiva com 11 vitórias e 1.150 XP |
| 2026-12-22 | [M12 · Desafios Diários](M12/README.md) | Edição diária decidida pelo servidor, tentativa oficial única, treino, sequência e meus resultados; E2E, capturas e vídeo |
| 2026-12-21 | [M13 · Clássico e Livre](M13/README.md) | Acesso pelo catálogo, regressão da campanha, regra dos 720 ticks e restauração cruzada |

## Identidade, sistemas compartilhados e validação

| Data | Relatório | Escopo verificado |
| --- | --- | --- |
| 2026-12-21 | [P00 · Identidade do produto](P00/README.md) | Nome do produto, abertura, documentação e testes locais selecionados |
| 2026-12-21 | [B01 · Motor, API e persistência](B01/README.md) | Laço único, comandos com recibo e revisão, bloco `support` v1, migração, saves, rollback, reinício e duas contas hospedadas (TestClient) |
| 2026-12-21 | [B02 · Chamados e indicadores](B02/README.md) | Oito estados, prazos P1–P4 e fórmulas de SLA, CSAT, TME, TMA, FCR, reabertura e backlog com exemplos calculados |
| 2026-12-21 | [B03 · Equipe e animações](B03/README.md) | Regras de energia, pausa e cobertura; atores e poses de atendimento, pausa para café, movimento reduzido, vídeos e A/B de desempenho |
| 2026-12-21 | [B04 · Correlação e eventos](B04/README.md) | Investigações com vínculos, reteste, recusa e precisão/cobertura; baralho de imprevistos com decisão, prazo e opção automática; lição de diagnóstico, investigação na Central e atualização de grupo |
| 2026-12-22 | [B05 · Menu e navegação](B05/README.md) | Catálogo, três aulas da Academia, confirmação de troca, resultados, histórico e atalhos de teclado |
| 2026-12-22 | [Q01 · Revisão integrada](Q01/README.md) | Regras e persistência, regressão do clássico, galeria, testes de produção e hospedagem local por convite |
