# M11 · Carreira em TI

**IncidentZero — IT Support & Operations Simulator**

**Estado: Carreira inicial validada (local), carreira completa planejada** ([relatório M11](../../audits/reports/implementacoes/M11/README.md)) · **ID** `M11` · **variant** `career`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## O que o jogador faz

Começar no primeiro dia de estágio, aprender a atender pessoas, passar por investigação e campo e chegar à direção de tecnologia. Cada promoção exige uma missão jogada de verdade e experiência acumulada. No painel, mostrar o cargo atual, uma tarefa concreta, a experiência necessária, a recompensa e o motivo de eventual bloqueio. O jogador pode praticar livremente os modos disponíveis sem comprometer a carreira.

M11 é uma trilha sobre os jogos M01–M10. Implementar a primeira parte depois de M01, M02 e M03. Finalizar quando todos os jogos necessários estiverem validados. Sem modos prontos para a próxima promoção, preservar XP e informar até onde a versão permite progredir. Não mostrar botão para iniciar uma missão inexistente.

## Promoções propostas

Ler cada linha como condição para **entrar** no cargo. XP é cumulativo, sem consumo. A vitória e a condição extra da linha devem ocorrer na mesma partida concluída de carreira, após alcançar o cargo anterior. Quando há duas vitórias na linha, guardar a primeira enquanto o jogador busca a segunda. Registrar cada marco uma única vez.

| Cargo | XP mínimo | Missão de promoção | Recompensa |
| --- | ---: | --- | --- |
| Estagiário de TI | 0 | Criar perfil e abrir a apresentação da central | Crachá provisório e guia de triagem |
| Técnico de Suporte | 100 | Vencer [Central](01-central-de-suporte.md) em qualquer nível | Crachá de técnico e histórico de atendimentos |
| Analista N1 | 200 | Vencer nova Central com pelo menos cinco fechamentos de primeiro contato | Insígnia de atendimento e ficha de qualidade |
| Analista N2 | 300 | Vencer [Suporte Presencial](03-suporte-presencial.md) com três visitas confirmadas de primeira | Maleta com acabamento alternativo |
| Analista N3 | 400 | Vencer [Investigação](02-investigacao-tecnica.md) com ao menos uma hipótese certa na primeira tentativa | Distintivo de diagnóstico e comparação de incidentes |
| Especialista em Redes | 500 | Vencer [Provedor](06-provedor-de-internet.md) restaurando a fibra no Norte | Emblema de redes e linha do tempo regional |
| Coordenador de TI | 700 | Vencer [Plantão](04-plantao-noturno.md) com repasse válido e [Contra o Relógio](09-contra-o-relogio.md) em partidas distintas | Identificação de coordenação e histórico de turnos |
| Gerente de TI | 800 | Vencer [Gestão](05-gestao-de-ti.md) com caixa final positivo | Crachá de gestão e comparativo mensal |
| Diretor de Tecnologia | 1.000 | Vencer [Empresa de Suporte](07-empresa-de-suporte.md) e [Sala de Crise](08-sala-de-crise.md) | Emblema executivo e galeria de clientes atendidos |
| CTO | 1.100 | Concluir [Sobrevivência](10-sobrevivencia.md) com vitória voluntária após pelo menos dois turnos completos | Distintivo final, retrospectiva e opção de continuar a jogar |

O marco inicial termina em Analista N3. Os demais pertencem à entrega completa. Todas as promoções são alcançáveis em `intern`. Orientações essenciais, recursos de acessibilidade, informações necessárias à vitória e modos avulsos permanecem disponíveis independentemente do cargo. As recompensas visuais nunca mudam prazos, equipe ou preço.

## Pontuação e persistência

1. Em `GET /api/support/career`, devolver cargo, XP confirmado, marcos, próxima missão, recompensas e histórico paginado da empresa ativa. Manter os recordes clássicos de `HallOfFameModal.tsx` e a progressão individual dos funcionários separados.
2. Ao iniciar via `POST /api/modes/start`, enviar `variant=career`, `mode_id` do jogo base, `mission_id` e dificuldade. Validar a missão e definir a semente no servidor. Reaproveitar o mesmo `mode_state` e a mesma condição de término do jogo. Registrar a tentativa fora dos slots restauráveis.
3. Uma vitória válida concede 100, 125 ou 150 XP conforme `intern`, `standard` ou `chaos`. Derrota concluída concede 20 XP de aprendizado uma vez por missão e dificuldade durante o cargo atual. Abandono, aula, treino, desafio diário, partida avulsa e recarga de resultado concedem zero. Em M10 usar o resultado definitivo. Não pagar por onda ou por turno em campanhas longas.
4. Em uma transação, validar o resultado final no servidor, inserir recibo exclusivo por proprietário e tentativa original, atualizar XP, registrar condições e promover até um cargo por resultado. O XP excedente permanece. Para cada missão vencida, registrar apenas um resultado por tentativa. Registrar a versão da regra. Se a tela cair durante a animação, ao reconectar mostrar o recibo, sem executar nova liquidação.
5. Propor tabelas próprias em `backend/app/models/` com migração Alembic. Chaves incluem o escopo autenticado e o perfil em uso. Impedir que restaurar um slot ou trocar o nome da empresa reduza XP, replique distintivos ou substitua a carreira de outra conta. Novo perfil válido inicia separado. Excluir uma partida não limpa histórico.

Os valores são parâmetros iniciais de balanceamento. A sequência mínima completa em `intern` exige onze vitórias com as metas correspondentes e soma 1.100 XP. Exemplo de borda, 300 XP obtidos antes de comprovar os cinco atendimentos de primeiro contato mantêm o indivíduo no cargo de Técnico de Suporte.

## Experiência de jogo

Acessar por Carreira no [menu](../base/05-menu-e-navegacao.md). Mostrar a tarefa atual no crachá e a próxima promoção na linha do tempo. Na primeira entrada de cada cargo, um colega apresenta a atribuição em uma fala curta, com opção de pular. No fim da missão exibir indicadores que explicam o progresso, incluindo qual condição não foi cumprida. O botão “Tentar de novo” cria outra tentativa legítima.

Animar entrega de crachá, gesto de cumprimento e breve reação dos colegas nas áreas existentes. Variar as reações e devolver o foco ao próximo objetivo. Com movimento reduzido, substituir a sequência por crachá estático, anúncio acessível e botão de continuar. Respeitar volume e idioma. Nada altera a planta do escritório.

## Aceite automatizado

Criar `backend/tests/test_support_career.py` e `frontend/e2e/support-career.spec.ts`. Usar perfil fictício e semente de fixture 1111 controlada no servidor.

| Dado | Ação | Resultado |
| --- | --- | --- |
| Estagiário, zero XP | Concluir M01 em `intern` e abrir o resumo duas vezes | 100 XP, uma promoção e um recibo |
| Técnico com XP suficiente | Vencer M01 com quatro e depois com cinco fechamentos de primeiro contato | A promoção ocorre apenas no segundo caso |
| Dois objetivos de coordenação | Cumprir M09, reiniciar o servidor e cumprir M04 | Os dois marcos permanecem e o cargo avança uma vez |
| Mesmo slot restaurado por duas abas | Finalizar em paralelo, inclusive após recarregar | Uma única liquidação de XP e distintivo |
| Duas contas com o mesmo nome local | Alternar login e retomar o jogo | Perfis e resultados independentes |
| Trilha completa | Executar onze vitórias mínimas, conferir XP e repetir M10 | CTO aos 1.100 XP, prêmio final concedido uma vez |

Testar derrota repetida, abandono, erro de gravação, ausência de missão disponível, idioma alternado durante promoção e migração de perfil clássico. Para a validação final, completar uma sequência alcançável com os modos reais, além das fixtures.

## Auditoria e capturas

Usar `audits/reports/implementacoes/M11/README.md` com seções datadas de carreira inicial e completa. Registrar a matriz de marcos, a evolução de XP, concorrência e restauração. Guardar o vídeo de promoção em `audits/reports/implementacoes/M11/evidencias/`. Em `docs/screenshots/modos/career/` gerar os pares `<cena>.png` e `<cena>-pt.png` de `first-day`, `mission-progress`, `promotion` e, na conclusão, `cto-retrospective`. Conferir espanhol e atualizar guias e galeria conforme o [protocolo](../qualidade/validacao.md).
