# M12 · Desafios diários e classificação

**IncidentZero — IT Support & Operations Simulator**

**Estado: Validada (local, 22/12/2026 · [relatório M12](../../audits/reports/implementacoes/M12/README.md))** · **ID** `M12` · **variant** `daily_challenge`

[Plano de implementação](../README.md) · [Roteiro](../roteiro.md) · [Validação e evidências](../qualidade/validacao.md)

## Experiência

Uma missão curta por dia, com as mesmas condições para participantes da mesma versão. Exibir o tipo de jogo, a meta extra, a duração simulada, a dificuldade fixa, o tempo para a troca e a situação da primeira tentativa. Permitir jogar novamente como treino. Preservar a privacidade dos perfis locais e hospedados.

Implementar após [Central](01-central-de-suporte.md), [Investigação](02-investigacao-tecnica.md), [Presencial](03-suporte-presencial.md), [Contra o Relógio](09-contra-o-relogio.md) e o registro persistente de [Carreira](11-carreira.md). Usar `variant=daily_challenge` e o `mode_id` do jogo base. A missão não atribui XP de carreira.

## Calendário reproduzível

- No servidor, obter a data UTC e contar dias inteiros desde 2026-01-01 UTC. Usar o resto da divisão por quatro como linha da tabela. Gerar `challenge_id` com data ISO, código de missão e versão do conjunto de regras. Na versão 1, a semente é o inteiro `AAAAMMDD` da data UTC. Não derivar a semente da conta, do relógio do navegador, do idioma ou do dispositivo.
- Congelar as regras e o conteúdo de cada tentativa na abertura. Mesma agenda, inventário, técnicos, custos e pistas para todos. Usar `standard`. Não incluir imprevistos extras nem vantagens de carreira. Alterações de balanceamento entram em uma nova edição e não mudam o ranking de uma edição iniciada.
- Mostrar troca à meia-noite UTC e a hora local correspondente. A pausa congela ticks de jogo, sem estender a data UTC. Uma tentativa aberta antes da virada pode terminar depois e conta para a data original. O desafio seguinte requer uma nova sessão. Não abandonar silenciosamente a anterior.

| Resto | Missão | Meta adicional à vitória do jogo base |
| ---: | --- | --- |
| 0 | Fila sob controle · M01 | Fechar ao menos cinco chamados no primeiro contato |
| 1 | Pista decisiva · M02 | Acertar a primeira hipótese em pelo menos duas ondas |
| 2 | Visita certeira · M03 | Confirmar quatro reparos na primeira viagem de cada chamado |
| 3 | Sprint de atendimento · M09 | Fechar todos os P1 dentro dos dois prazos |

Validar a possibilidade de vencer em cada edição ao gerar os casos. Rodar um teste de referência para cada uma das quatro missões. Por exemplo, 2026-01-01 usa M01 com semente 20260101 e 2026-01-04 usa M09 com semente 20260104. A troca de 23h59 para 00h00 deve ocorrer mesmo com o cliente em outro fuso.

## Tentativas e retomada

1. `GET /api/support/daily` devolve a edição atual, horário do servidor, objetivos, disponibilidade, última tentativa da conta e resultados pessoais. Mostrar o resumo antes de consumir a tentativa.
2. `POST /api/modes/start` recebe `challenge_id`, variante, jogo base e `request_id` conforme B01. Validar no servidor. Reservar a tentativa oficial ao confirmar início, atomicamente, uma por edição e proprietário. No hospedado o proprietário da tentativa é a conta, independentemente de renomear ou trocar a empresa. No local é o perfil escolhido. Um duplo clique deve abrir a mesma tentativa.
3. Manter uma única linha de tempo oficial no servidor, com retomada pelo snapshot mais recente. Desabilitar gravação e restauração manual de slots nessa tentativa, inclusive via API. Ao tentar substituir a sessão, informar que o abandono consumirá a tentativa. Conservar os três slots normais intactos. Se houver queda antes do resultado, oferecer retomar.
4. Derrota, vitória ou abandono encerram a primeira tentativa. Uma partida posterior é identificada como treino desde a abertura e usa a mesma configuração. Um treino nunca altera o resultado original ou marcas oficiais. Sem servidor, exibir indisponibilidade e não criar placar local fictício.
5. Registrar a duração em ticks de simulação. Pausa, dificuldade visual, redução de movimento, idioma e velocidade de reprodução não alteram a pontuação. A pontuação, metas, horários e estatísticas vêm do servidor.

## Pontos e recordes

Para vencer o desafio, vencer o jogo base **e** a meta diária. Exibir separadamente os dois resultados. Só vitórias oficiais entram na classificação. Derrota e abandono ficam no histórico. Calcular pontos inteiros por `max(0, 100 × fechados no SLA + 25 × fechados fora do SLA + 200 × meta extra atingida − 30 × reaberturas)`. A meta vale 1 ou 0. Usar o total de recusas como reaberturas. Onze fechados no prazo, dois fora, meta atingida e uma recusa rendem 1.320 pontos.

Ordenar por pontos decrescentes, mais fechamentos no prazo, menos reaberturas e menor tick de conclusão. Empates completos dividem posição. Comparar apenas a mesma edição. Para histórico individual, agrupar recordes por modo, versão e dificuldade. Exibir sequência de dias com vitória, calculada pela data UTC da edição e recalculada quando terminar uma partida antiga.

A entrega inicial inclui histórico privado, série de vitórias e comparação com as próprias tentativas de treino devidamente identificadas. Uma classificação compartilhada entre contas hospedadas é opcional e exige adesão expressa, apelido escolhido, retirada da participação e armazenamento separado de resultados públicos mínimos. Jamais listar e-mails, identificadores técnicos, chaves de acesso, nomes internos ou empresas de outras contas. Não consultar bancos de outras instâncias para montar ranking. Sem essa integração, chamar a tela de “Meus resultados”.

## Interface, testes e evidências

No menu diário, mostrar calendário, condição oficial ou treino e prévia do jogo base. No resultado animar a marcação do dia e o preenchimento do objetivo. Com movimento reduzido, atualizar texto, ícone e foco instantaneamente. Manter o escritório e os cinco racks inalterados.

Criar `backend/tests/test_daily_challenge.py` e `frontend/e2e/support-daily.spec.ts` com relógio UTC controlado no ambiente de teste.

| Dado | Ação | Resultado |
| --- | --- | --- |
| Duas contas e a mesma edição | Jogar decisões iguais em velocidades e idiomas diferentes | Eventos, ticks e pontos idênticos, histórico separado |
| Duas abas | Confirmar início em paralelo e tentar restaurar slot | Uma tentativa, nenhuma reversão e slots intactos |
| Tentativa em curso às 23h59 UTC | Reiniciar servidor e concluir no dia seguinte | Um recibo na edição original e nova data disponível |
| Vitória base sem meta extra | Consultar histórico e vencer depois no treino | Sem classificação oficial e sem XP |
| Resultado salvo | Repetir comando de término e adulterar pontos no pedido | Sem segunda inscrição nem pontuação fornecida pelo cliente |
| Duas edições com regras diferentes | Consultar recordes | Comparação restrita à própria edição e versão |

Criar `audits/reports/implementacoes/M12/README.md` com quatro datas de referência, simuladores de relógio usados, testes de isolamento, contagem de registros e limites da classificação disponível. Guardar a retomada em `audits/reports/implementacoes/M12/evidencias/`. Capturar em `docs/screenshots/modos/daily_challenge/` os pares `<cena>.png` e `<cena>-pt.png` de `daily-briefing`, `official-run`, `daily-result` e `practice-history`. Validar espanhol e atualizar guias e galeria conforme o [protocolo](../qualidade/validacao.md).
