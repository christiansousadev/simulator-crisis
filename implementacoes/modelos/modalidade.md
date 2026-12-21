# MXX · <Nome do jogo>

**IncidentZero — IT Support & Operations Simulator**

**Estado** · Planejado · **mode_id** `<identificador_em_ingles>`

[Índice](../README.md) · [Roteiro](../roteiro.md) · [Validação](../qualidade/validacao.md)

Copie para `implementacoes/modos/XX-nome-do-jogo.md`, substitua os marcadores e remova esta orientação. Atualize o índice, a ordem de execução e as dependências. Não reutilize um identificador existente.

## Experiência e dependências

O jogador assume <papel>, recebe <situação> e precisa escolher entre <alternativas com efeitos diferentes>. A partida termina quando <condição objetiva>. Indicar as entregas necessárias, o que é compartilhado com elas e qual é a novidade jogável. Manter o escritório e a sala de servidores prontos.

## Regras do jogo

- Definir horário, fase inicial, casos disponíveis, recursos, relógio, frequência de eventos, alternativas e resultado de não agir.
- Descrever, em ordem, uma jogada de abertura, a decisão mais difícil e um encerramento. Incluir consequências, recuperação de erro e forma de repetir a partida.
- Informar vitória, derrota, empate, desistência, resultado parcial e prioridades na avaliação. Incluir fórmula, exemplo calculado, limites inclusivos e amostra vazia.

| Dificuldade | Equipe, recursos e ajuda | Demanda e horários | Condições de sucesso |
| --- | --- | --- | --- |
| `intern` | <preencher> | <preencher> | <preencher> |
| `standard` | <preencher> | <preencher> | <preencher> |
| `chaos` | <preencher> | <preencher> | <preencher> |

## Estado e integração

Descrever o `mode_state` privado, o estado público, ações e campos de `payload`, pré-condições, transições, erros, custos e efeitos no relógio. Especificar como salvar e retomar uma ação crítica, lidar com repetição, validar a conta e registrar o resultado uma vez. Identificar arquivos existentes e novos. Listar exceções aos contratos B01–B05 e justificar.

## Direção visual, animações e acessibilidade

Desenhar o fluxo do menu ao resumo. Definir quem se move, o que sinaliza a intenção, o gesto, o contato com o ambiente, o retorno, o áudio e a alternativa para movimento reduzido. Especificar teclado e localização EN, PT-BR e ES. Indicar como detectar sobreposição no HUD e regressão de desempenho.

## Aceite automatizado

| Dado | Quando | Então |
| --- | --- | --- |
| <semente e estado exato> | <ação e tick> | <valor esperado> |

Cobrir pelo menos vitória, derrota, fronteira, erro de entrada, reenvio, pausa, restauração, recarga, duas contas e retorno ao clássico. Identificar arquivos de testes e a trajetória vencedora por nível.

## Auditoria e capturas

Após a implementação, gerar `audits/reports/implementacoes/MXX/README.md` com o [modelo](../modelos/auditoria.md) e evidências em `evidencias/`. Especificar nomes e condições dos pares EN/PT-BR em `docs/screenshots/modos/<mode_id>/`, do início à decisão, consequência e resultado. Seguir o protocolo e atualizar os guias afetados, a galeria, o roteiro e o índice de auditorias.
