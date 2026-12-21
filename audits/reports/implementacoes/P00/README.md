# P00 · Identidade do produto e especificações de suporte

[Auditorias da expansão](../README.md) · [Guia PT-BR](../../../../README.pt-BR.md) · [Guide EN](../../../../README.md) · [Plano de implementação](../../../../implementacoes/README.md)

**21 de dezembro de 2026** · Validação local da identidade e revisão documental. Base `f107090` da branch `feature/living-office-and-professional-polish`, com as alterações locais desta entrega. Ambiente Windows, PowerShell, Python 3.12.5, Node 24.24.0, npm 11.21.3 e Chromium do Playwright.

## Escopo concluído

- Aplicado o nome **IncidentZero — IT Support & Operations Simulator** aos guias, arquitetura, metadados de compartilhamento, título do navegador, PWA e identificação da API. A abertura e os créditos apresentam o subtítulo localizado. O nome curto continua IncidentZero. Em largura compacta, o subtítulo do cabeçalho cede espaço ao seletor de empresa.
- Mantidos os nomes técnicos dos pacotes, serviços, repositório, diretórios de dados, chaves de armazenamento, sessão e empresas. As regras da partida e a disposição dos cinco racks permanecem iguais.
- Criados 23 arquivos Markdown em `implementacoes/`. O [roteiro](../../../../implementacoes/roteiro.md) referencia cinco contratos, dez jogos propostos, carreira, desafios e compatibilidade do clássico. Completam o conjunto o índice, o [protocolo de qualidade](../../../../implementacoes/qualidade/validacao.md) e os dois modelos.
- A revisão comparou as fichas e corrigiu, entre outros pontos, a ordem de despacho de visitas em M05 e o tempo de reparo sobreposto em M06. O P1 coletivo de M08 e M10 tem prazo próprio para acomodar a validação de estabilidade. Todos os valores novos ainda dependem de teste com o jogo implementado.

## Testes realizados

| Local | Execução | Resultado observado |
| --- | --- | --- |
| `backend/` | `python -m pip check` e `python -m ruff check .` no ambiente virtual | Dependências consistentes e análise aprovada |
| `backend/` | `python -m pytest tests -p no:cacheprovider --basetemp <temporário> -q --tb=short` | 161 aprovados |
| `backend/` | Leitura de `app.openapi()["info"]["title"]` | Nome canônico seguido de “API” |
| `frontend/` | `npx tsc --noEmit` e `npm run lint -- --ignore-pattern .scratch --max-warnings 0` | Aprovados. Diretório local de rascunhos excluído do lint |
| `frontend/` | `npm test -- --maxWorkers=4` | 803 aprovados em 87 arquivos |
| `frontend/` | `npm run test:e2e -- capture-screenshots` com saída temporária | 2 aprovados, galeria local EN e PT-BR |
| `frontend/` | `npm run test:production` com saída temporária | 2 aprovados, incluindo título, manifesto, PWA, movimento da patrulha e movimento reduzido |
| `frontend/` | `npm run test:e2e -- smoke.spec.ts responsive-matrix.spec.ts` | 5 aprovados, abertura, teclado e matriz parcial de resolução e zoom em PT-BR, ES e EN |
| Raiz | Verificação estática de UTF-8, tabelas, links relativos, arquivos acessíveis pelo índice, 13 identificadores e destinos previstos | Documentos acessíveis e referências locais resolvidas |
| Raiz | `git -c core.whitespace=cr-at-eol diff --check` | Sem erros ao considerar o fim de linha CRLF já usado nos guias |

O Playwright usou servidores descartáveis e portas separadas. O ambiente restrito impediu o encerramento automático dos dois primeiros pares de servidores. Após os testes, os processos temporários identificados por comando e porta foram finalizados. As duas execuções concluíram com código zero. A terceira execução encerrou normalmente.

## Evidência visual

| Cena | Português | English |
| --- | --- | --- |
| Abertura com a nova identificação | [Tela inicial PT-BR](../../../../docs/screenshots/title-screen-pt.png) | [Title screen EN](../../../../docs/screenshots/title-screen.png) |

As duas capturas de 1600 × 1000 foram abertas e inspecionadas. A identificação da linha de produto aparece no canto superior esquerdo e o seletor de empresa permanece acessível. As outras 32 imagens da [galeria](../../../../docs/screenshots/README.md) permanecem na revisão anterior. Não foram publicadas cenas simulando os novos jogos.

## Limites e parecer

Aprovada a etapa de identidade e especificação no escopo local acima. Não houve migração de saves, criação dos modos, alteração da sala ou publicação. O conjunto executado não inclui a suíte E2E integral, medição de cobertura, benchmarks, testes Docker ou nova homologação por convite. O [registro hospedado de 18 de dezembro](../../HOSTED_RELEASE_2026-12-18.md) corresponde à versão daquela data. Não estender seu parecer para esta revisão.
