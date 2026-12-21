# IncidentZero — IT Support & Operations Simulator

Esta pasta reúne as especificações para transformar o IncidentZero em uma coleção de jogos de suporte e operações de TI. A primeira experiência nova será comandar uma central de chamados durante um turno. O jogador poderá depois investigar falhas, atender pessoalmente, assumir plantões e administrar equipes e contratos.

**Situação do projeto** · A identidade P00 já foi aplicada. A versão jogável inclui a **Central de Suporte (M01)** sobre o núcleo de suporte (B01/B02), o novo catálogo de jogos e o acesso às seis missões clássicas, ao modo livre e aos cenários personalizados. Os demais nove jogos de suporte, a carreira e os desafios diários seguem planejados. Acompanhe o [registro de progresso](PROGRESSO.md). [Verificação da marca](../audits/reports/implementacoes/P00/README.md) · [Jogo atual](../README.pt-BR.md) · [Galeria atual](../docs/screenshots/README.md).

## Comece aqui

1. Abra o [roteiro](roteiro.md). Localize a entrega pedida e confira os pré-requisitos no código e nos relatórios. Se o pedido for começar a expansão do zero, siga a primeira etapa aberta.
2. Leia os contratos abaixo, o arquivo da modalidade e o [protocolo de validação](qualidade/validacao.md). Confira a árvore local, as instruções do repositório e as mudanças em andamento. Caminhos do código são relativos à raiz.
3. Implemente uma etapa verificável por vez. Preserve o trabalho existente. Uma decisão específica do modo prevalece sobre o valor padrão de balanceamento, mas nunca pode dispensar isolamento de contas, compatibilidade dos saves, acessibilidade ou testes.
4. Execute as verificações, examine as imagens, registre o resultado com o [modelo de auditoria](modelos/auditoria.md) e atualize o roteiro. Só apresente uma funcionalidade como jogável quando houver uma partida completa validada. Documente falhas e continue o que for independente.

## Contratos de implementação

| Arquivo | Decisões compartilhadas |
| --- | --- |
| [B01 · Motor e persistência](base/01-motor-e-persistencia.md) | Relógio, API, comandos, WebSocket, dados salvos e contas |
| [B02 · Chamados e indicadores](base/02-chamados-e-indicadores.md) | Fila, prioridades, atendimento, prazos e fórmulas |
| [B03 · Equipe e animações](base/03-equipe-e-animacoes.md) | Níveis, jornada, deslocamentos, personagens e som |
| [B04 · Correlação e eventos](base/04-correlacao-e-eventos.md) | Causas compartilhadas, falhas independentes e imprevistos |
| [B05 · Menu e navegação](base/05-menu-e-navegacao.md) | Abertura, seleção, acessibilidade, progresso e resultado |

## Catálogo de jogos

Os códigos M identificam especificações. Os nomes em inglês na última coluna são chaves estáveis para código, telemetria local, testes e pastas de imagens. A ordem de implementação segue as dependências do roteiro.

| Especificação | Decisão principal do jogador | Chave |
| --- | --- | --- |
| [M01 · Central de Suporte](modos/01-central-de-suporte.md) | Qual chamado responder primeiro e a quem atribuí-lo? | `help_desk` |
| [M02 · Investigação Técnica](modos/02-investigacao-tecnica.md) | Que evidência separa um problema local de uma falha compartilhada? | `technical_investigation` |
| [M03 · Suporte Presencial](modos/03-suporte-presencial.md) | Quem enviar, com qual equipamento e por qual sequência de visitas? | `field_support` |
| [M04 · Plantão Noturno](modos/04-plantao-noturno.md) | Quando acordar um especialista e o que repassar à próxima equipe? | `night_shift` |
| [M05 · Gestão de TI](modos/05-gestao-de-ti.md) | Como equilibrar orçamento, escala e qualidade durante o mês? | `it_management` |
| [M06 · Provedor de Internet](modos/06-provedor-de-internet.md) | Há uma falha regional ou problemas em residências isoladas? | `isp_support` |
| [M07 · Empresa de Suporte](modos/07-empresa-de-suporte.md) | Quais contratos aceitar e como manter clientes de portes diferentes? | `managed_services` |
| [M08 · Sala de Crise](modos/08-sala-de-crise.md) | Como restaurar serviços e comunicar a recuperação? | `crisis_room` |
| [M09 · Contra o Relógio](modos/09-contra-o-relogio.md) | Como resolver o máximo de casos com qualidade em quatro horas virtuais? | `time_attack` |
| [M10 · Sobrevivência](modos/10-sobrevivencia.md) | Quando gastar recursos para sobreviver à próxima onda? | `survival` |

### Progressão e compatibilidade

| Especificação | Função | Chave |
| --- | --- | --- |
| [M11 · Carreira](modos/11-carreira.md) | Progredir de estagiário a CTO jogando os modos existentes | `career` |
| [M12 · Desafios Diários](modos/12-desafios-diarios.md) | Competir com uma combinação reproduzível de condições e metas | `daily_challenge` |
| [M13 · Clássico e Livre](modos/13-classico-e-livre.md) | Manter a campanha atual, o modo livre e os cenários personalizados | `classic` |

M11 e M12 usam um jogo do catálogo como base. Em M11 a chave de catálogo `career` também é o valor da variante. Em M12 a variante `daily_challenge` funciona do mesmo modo. M13 encaminha para o motor atual. A sala de servidores continua pronta e com o desenho existente em todas as modalidades. Não incluir construção, reposicionamento, venda de racks nem editor do escritório.

## Prompt para a próxima IA

Copie o bloco abaixo. Para executar uma entrega específica, troque “a primeira entrega aberta” pelo código do roteiro.

```text
Trabalhe no repositório IncidentZero — IT Support & Operations Simulator.
Leia implementacoes/README.md, implementacoes/roteiro.md e os contratos
e especificações que eles indicam. Execute a primeira entrega aberta
com dependências satisfeitas. Verifique o estado real antes de editar.
Implemente as regras no servidor, a interface nos três idiomas, as
animações acessíveis, a persistência e os testes pertinentes à entrega.
Preserve a campanha, o modo livre, os saves, o isolamento das contas
e a sala de servidores pronta. Não adicione um modo de construção.
Siga implementacoes/qualidade/validacao.md e use o modelo de auditoria.
Atualize o roteiro, os dois READMEs, a documentação técnica, as auditorias
e a galeria conforme o que realmente mudou. Valide links e inspecione
as evidências. Informe arquivos, testes executados, resultados reais,
limitações e próxima entrega viável. Não publique nem faça push sem pedido.
```

Para planejar mais um jogo no futuro, use o [modelo de modalidade](modelos/modalidade.md). Mantenha este índice, o roteiro, os nomes de arquivos e os identificadores de modo em acordo.
