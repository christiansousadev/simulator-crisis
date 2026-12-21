# B05 · Abertura, seleção e navegação

[Índice](../README.md) · [Roteiro](../roteiro.md) · [Clássico](../modos/13-classico-e-livre.md) · [Validação](../qualidade/validacao.md)

**Estado** · Em validação ([relatório B05](../../audits/reports/implementacoes/B05/README.md)): catálogo, briefing, troca confirmada, resultado e histórico entregues com M01; carreira entregue com M11 inicial ([relatório M11](../../audits/reports/implementacoes/M11/README.md)); desafio e Academia de suporte entram com M12. O nome canônico é **IncidentZero — IT Support & Operations Simulator**. Usar IncidentZero nos espaços compactos e traduzir a descrição do simulador dentro da interface. A empresa fictícia do jogador pode ter outro nome. Manter o enquadramento isométrico, o âmbar e o contraste da [abertura atual](../../docs/screenshots/title-screen-pt.png).

## Mapa de telas

| Ação | Comportamento esperado |
| --- | --- |
| Continuar | Quando houver sessão válida para a empresa, mostrar modo, dificuldade, turno e objetivo pendente. Retomar a sessão pausada até confirmação. Sem sessão, manter a entrada rápida no turno livre. |
| Novo jogo | Abrir o catálogo. Manter o clássico acessível enquanto apenas um modo estiver pronto. Selecionar nunca descarta o progresso atual. |
| Carreira | Exibir cargo, experiência, próxima missão, recompensas e histórico de promoções de [M11](../modos/11-carreira.md). |
| Desafio diário | Exibir a data de referência do servidor, condições, placar pessoal e situação da tentativa de [M12](../modos/12-desafios-diarios.md). |
| Partidas salvas | Mostrar os três slots com empresa, objetivo, instante, dificuldade, versão compatível e confirmação de substituição. |
| Estatísticas e recordes | Conservar o salão da fama clássico e separar partidas, desafios e recordes por modo, regras e dificuldade. Permitir rever um resultado sem recarregar o save. |
| Academia | Oferecer uma tarefa curta de triagem, uma de diagnóstico e uma visita conforme os recursos disponíveis. Preservar ajuda e glossário atuais. Treino não concede XP permanente. |
| Configurações e créditos | Manter idioma, áudio, redução de movimento e créditos. Conservar entrada por convite e saída da conta no hospedado. |

Organizar ações frequentes em primeiro plano. Agrupar academia, estatísticas e opções secundárias em navegação complementar para o menu não ocultar o escritório. O protótipo de fluxo deve funcionar por teclado antes de animar o fundo.

### Novo jogo

- Agrupar Central, Investigação, Presencial e Plantão em **Atendimento**. Agrupar Gestão, Provedor e Empresa em **Operações**. Agrupar Sala de Crise, Contra o Relógio e Sobrevivência em **Crises e desafios**. Manter **Clássico e Livre** levando ao seletor de [M13](../modos/13-classico-e-livre.md). Oferecer acesso à carreira também pelo catálogo, sem duplicar o progresso.
- Renderizar somente itens liberados pelo servidor. O roteiro fica na documentação. Não publicar cartões inativos com promessas. Uma missão real bloqueada na carreira explica o requisito e oferece o treino disponível.
- Cada escolha mostra uma cena curta específica, uma decisão real, tempo estimado em 1×, objetivo e condições de derrota. Exemplos de cena incluem um técnico atendendo ao telefone, uma saída com maleta, um diagnóstico no monitor e uma reunião de crise. Reutilizar a direção de [B03](03-equipe-e-animacoes.md). Executar apenas a prévia focada. Oferecer quadro estático equivalente sem movimento.
- Seleção → dificuldade → briefing → confirmação de troca de sessão, se necessária → início pausado. Ao voltar, manter foco, modo e dificuldade anteriores. Exibir valores reais dos três níveis de cada modalidade. Exemplo de M01 padrão, 14 chamados, 11 fechamentos, 80% de SLA, 75 de satisfação, nenhum P1 pendente.
- Na primeira partida, apontar como responder, distribuir e acompanhar. Permitir pular e rever instruções. Ao concluir, mostrar “O que aconteceu”, “Como isso afetou o resultado” e uma decisão a experimentar. Oferecer repetir nas mesmas condições quando permitido, consultar estatísticas ou voltar ao menu.

## Integração e interface

Preservar `frontend/src/components/modals/TitleScreen.tsx`, `ScenarioSelectModal.tsx`, `SaveMenu.tsx`, `PostMatchDebriefModal.tsx` e `HallOfFameModal.tsx`. Introduzir um seletor de modos entre a abertura e o seletor clássico. Evitar reaproveitar o contador de capítulos como contador dos jogos. Atualizar os fluxos que hoje clicam em `new-game` e esperam sete entradas, incluindo `frontend/e2e/capture-screenshots.spec.ts`. Manter o teste de sete **dentro** do clássico. Interceptar atalhos globais via `frontend/src/hooks/useGameShortcuts.ts` quando houver diálogo ou edição de texto.

Na partida, preservar a cena como área principal. Mostrar hora, ritmo, meta e riscos imediatos na barra superior. Abrir a fila pelo dock e reservar o painel lateral para detalhes da pessoa selecionada. Um marcador de prioridade precisa de texto ou forma além de cor. Não cobrir o botão de pausa, alertas ou destinos de interação. Manter destaque na fila e no escritório sincronizados por ID. Sintetizar novos alertas para leitores de tela sem anunciar cada frame.

**Estados obrigatórios** · Carregando, sem rede, sessão expirada, sem registros, erro de versão, ação em envio, revisão desatualizada e restauração concluída. Se o servidor cair, permitir navegar na ajuda local e informar que jogar requer conexão. O shell offline da PWA não autoriza gravar decisões sem validação do servidor.

**Localização** · Novas chaves em `frontend/src/i18n/flowStrings.ts` e `translations.ts` conforme o tipo, com os equivalentes em `locales/pt-BR/` e `locales/es/`. Localizar plurais, nomes, datas, custos e avisos. Manter identificadores no código. Distinguir moeda da partida e idioma selecionado. Trocar o idioma preserva ações, painéis abertos e tempos.

## Aceite

1. Com conta sem histórico, iniciar clássico e depois M01. Com partida ativa, cancelar uma troca e verificar que a sessão anterior continua intacta. Repetir após restaurar slot de outro modo.
2. Percorrer abertura, filtros, briefing, confirmação e resultado por Tab, setas, Enter e Esc. Garantir foco inicial, contido nos diálogos e devolvido ao acionador no fechamento. Ativar som e reduzir movimento separadamente.
3. Verificar 1600 × 1000, 1366 × 768 e largura compacta de 390 px, com rolagem onde necessária para alcançar todos os controles. Testar zoom de 200% nos menus. Verificar inglês, PT-BR e espanhol, nome de empresa longo e abertura hospedada.
4. Cobrir clique duplo em iniciar, desconexão entre briefing e confirmação, login expirado, catálogo vazio e modo ausente. Sem início duplo, perda de save ou partida fantasma.
5. Registrar catálogo, briefing e resultado em pares EN/PT-BR. Usar `docs/screenshots/modos/catalog/` para o catálogo e a pasta da modalidade para as outras cenas. Ao mudar a abertura publicada, renovar os dois arquivos `title-screen` da galeria principal.
