# Protocolo de validação, auditoria e screenshots

[Índice](../README.md) · [Roteiro](../roteiro.md) · [Modelo do relatório](../modelos/auditoria.md) · [Índice das auditorias da expansão](../../audits/reports/implementacoes/README.md)

Aplicar a cada entrega e repetir na revisão integrada. Para uma base técnica, documentar o contrato, os testes e o primeiro fluxo que a utiliza. Registrar “não se aplica” com justificativa para artefatos visuais sem alteração de tela. Para cada jogo, inspecionar a partida real e produzir as evidências previstas. Não criar imagens fictícias ou atribuir aprovação a testes futuros.

## 1. Estabelecer o ponto de partida

- Ler [testes](../../docs/TESTING.md), [CI](../../.github/workflows/ci.yml), [arquitetura](../../ARCHITECTURE.md), [hospedagem](../../docs/HOSPEDAGEM.md) e a ficha do modo. Confirmar as versões e scripts existentes. Registrar branch, revisão base, alterações locais relevantes, sistema, navegador e versões de Python, Node e dependências.
- Usar Python 3.12 com o ambiente de `backend/`, Node 24.15+ da linha 24, dependências do lockfile em `frontend/` e Chromium do Playwright. Em ambiente novo seguir o preparo do [guia](../../README.pt-BR.md). Não versionar dependências nem inventar scripts de teste.
- Usar banco, perfis, diretórios de auditoria e portas descartáveis. Nunca consumir convites, chaves, slots ou dados reais. Tratar nomes de empresas e contas em evidências como dados fictícios. Não copiar tokens, arquivos de ambiente ou valores de cookies para Markdown, captura ou vídeo.
- Registrar baseline antes da mudança visual ou de desempenho. Selecionar semente, dificuldade e decisões. Usar a mesma sequência no teste repetido. Fixar relógio apenas em fixtures e nunca acrescentar rotas de depuração à produção.

## 2. Matriz mínima de cada jogo

| Área | Cenários | Evidência que deve existir |
| --- | --- | --- |
| Regras | Tabelas do modo, vitória, derrota, igualdade e um valor além do limite. Três dificuldades quando elegíveis. | Testes determinísticos e resultado calculado manualmente para ao menos um caso |
| Relógio | Pausa antes e durante uma tarefa, 1×/2×/5×, aba oculta, virada de turno e conclusão no último tick | Horários e comparação do resultado da mesma sequência |
| Concorrência | Repetição de comando, revisão antiga, duplo clique e duas abas | Uma transição ou cobrança, erro recuperável e estado sincronizado |
| Persistência | Save antigo, novo, corrompido, restauração durante tarefa, reinício do backend e migração em banco vazio e anterior | IDs, saldo, agenda, indicadores e recibos preservados |
| Navegação | Abrir, iniciar, cancelar troca, retomar, encerrar, repetir e voltar ao clássico | Teste de navegador e resumo de partida |
| Interface | Inglês, PT-BR e espanhol, teclado, foco, volume desligado e redução de movimento | Pares de screenshots, verificação ES e vídeo para movimentos alterados |
| Hospedagem | Duas contas, expiração, isolamento de HTTP, WebSocket, histórico, progresso e slots | Execução em ambiente descartável sem credenciais em evidências |
| Regressão | Seis missões, turno livre, personalizados, economia, HUD, cinco racks fixos e ausência de construção | Testes clássicos e verificação dos fluxos alterados |
| Desempenho | Equipe grande, fila cheia, várias ações simultâneas, 5× e retomada após pausa | Medição antes/depois no mesmo ambiente e análise das diferenças |

Para cada nível, provar pelo menos uma estratégia vencedora com comandos válidos e uma sequência que leva à derrota. Repetir nos limites de recursos. Comparar chamadas planejadas e emitidas, prazos, saldo e resultado sem arredondar os critérios de vitória. Não reduzir metas só para passar nos testes. Quando uma semente for inviável, explicar a causa e corrigir a regra ou o gerador.

## 3. Executar e registrar

Comandos de referência em PowerShell, cada bloco iniciado na raiz do projeto. Se o pipeline mudar, atualizar este documento junto com os comandos. Conferir o código de saída de cada comando. Registrar testes ignorados, tentativas repetidas e falhas antes e depois da correção.

### Backend

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe -m ruff check .
.\.venv\Scripts\python.exe -m pytest tests/ -v --cov=app --cov-report=term-missing --cov-fail-under=74
```

Usar banco temporário e cobertura em diretório próprio da execução. Conferir se a configuração de teste realmente isolou o banco antes de rodar migrações. Rodar o teste focado da ficha ao desenvolver, depois a suíte completa.

### Frontend e navegador

```powershell
Set-Location frontend
npm.cmd run lint
npm.cmd audit --audit-level=high
npx.cmd tsc --noEmit
npm.cmd run test:coverage -- --maxWorkers=4 --coverage.thresholds.lines=57 --coverage.thresholds.statements=57 --coverage.thresholds.functions=47 --coverage.thresholds.branches=78
npm.cmd run build
npm.cmd run test:e2e
npm.cmd run test:production
```

Executar os dois comandos de navegador em sequência. Eles usam os servidores descritos em `frontend/playwright.config.ts` e `frontend/playwright.production.ts`. Se necessário escolher portas livres com `E2E_FRONTEND_PORT` e `E2E_BACKEND_PORT`. A suíte de produção verifica o pacote compilado, a PWA, atualização do worker, shell offline e animação. O teste de produção local não comprova publicação em servidor real.

**CI e hospedagem** · Reproduzir as etapas de imagens Docker e de duas contas da [CI](../../.github/workflows/ci.yml) em homologação isolada. Usar [HOSPEDAGEM](../../docs/HOSPEDAGEM.md) e `frontend/scripts/check-hosted.mjs` com certificados e arquivos de chave temporários. Verificar dados de duas contas antes e depois de restaurar um slot. Registrar explicitamente etapas não executadas. Só descrever a versão como validada para hospedagem após obter essa evidência.

**Movimento e desempenho** · Seguir [B03](../base/03-equipe-e-animacoes.md), [direção de arte](../../docs/art-direction/ART_DIRECTION.md), [áudio](../../docs/AUDIO.md) e [desempenho](../../docs/PERFORMANCE.md). Se houver mudanças na cena, em `frontend/` executar `npm run bench -- --scenarios staff-8,staff-max --runs 3`. Relatar FPS, tempo de quadro p95, consumo de memória, nós SVG e custo de atualização dos personagens. Distinguir GPU real e renderização por software. Investigar regressões em relação à linha de base. Inspecionar se os pés deslizam, se há atravessamento de móveis, cortes bruscos ou animação repetida em massa.

## 4. Produzir imagens e vídeos

| Conteúdo | Destino versionado |
| --- | --- |
| Cenas públicas atuais da abertura e do clássico | `docs/screenshots/` e [índice da galeria](../../docs/screenshots/README.md) |
| Cenas do novo jogo | `docs/screenshots/modos/<mode_id>/<cena>.png` em inglês e `<cena>-pt.png` em PT-BR |
| Menu comum | `docs/screenshots/modos/catalog/` |
| Resultado e procedimentos de uma entrega | `audits/reports/implementacoes/<ID>/README.md` |
| Animações, séries de quadros e medições relevantes | `audits/reports/implementacoes/<ID>/evidencias/` |

1. Em cada jogo, criar um teste de captura em `frontend/e2e/` reutilizando o padrão de `capture-screenshots.spec.ts`. Usar a lista de cenas do respectivo Markdown. Inicializar conta fictícia, semente, idioma e armazenamento antes da abertura. Confirmar por estado que a cena está pronta. Usar Chromium a 1600 × 1000 e a mesma revisão e momento de jogo por par. Desativar textos de depuração e aguardar fontes e traduções.
2. Sem `UPDATE_SCREENSHOTS=1`, escrever em `testInfo.outputDir`. Comparar visualmente e publicar somente as imagens pertinentes. Para renovar a galeria principal inteira, seguir as [instruções de captura](../../docs/screenshots/README.md). O teste atual gera as cenas locais. A abertura de convite usa o teste hospedado. Novos jogos precisam de fluxos próprios antes de entrarem na galeria.
3. Para evidenciar movimento, gravar ao menos uma sequência de decisão, reação, efeito e retorno, além da alternativa com movimento reduzido. Usar a estrutura de `frontend/e2e/capture-evidence.spec.ts` como referência. Esse arquivo tem destino histórico fixo. Criar saída nova por entrega em vez de sobrescrevê-lo. Remover da seleção para versionamento arquivos temporários, traces de falha e gravações com informações privadas.
4. Conferir PNGs abrindo os arquivos. Verificar idioma, legibilidade, foco, sobreposição, enquadramento e correspondência com o estado. Rever vídeos em velocidade normal e conferir os quadros problemáticos. Reprovar pares faltando, vazios, iguais por erro de tradução ou mostrando uma cena diferente da legenda. Em 1366 × 768 e largura compacta, verificar acesso aos controles. Registrar espanhol, teclado e redução de movimento mesmo sem imagem pública extra.
5. Adicionar links relativos e legendas nos dois idiomas à galeria e ao relatório. Em caso de mudança compartilhada, recapturar todas as cenas afetadas dos jogos já entregues. Manter material histórico datado e substituir apenas os arquivos da galeria vigente.

## 5. Atualizar documentação e concluir

- Copiar o [modelo de auditoria](../modelos/auditoria.md) para a pasta da entrega. Adicionar um link ao [índice das auditorias](../../audits/reports/implementacoes/README.md). Revisar `audits/docs/`, `audits/docs/implementations/` e `audits/specs/`. Atualizar documentos vivos de arquitetura, SLA, equipe, cenários, governança, qualidade e animação quando a entrega afetar seu conteúdo. Preservar relatórios históricos como registro da época.
- Atualizar [README em inglês](../../README.md), [README em português](../../README.pt-BR.md), [changelog](../../CHANGELOG.md), [arquitetura](../../ARCHITECTURE.md), guias de teste, áudio, hospedagem e desempenho conforme o impacto. Guias públicos mostram apenas funcionalidades verificadas. No relatório, listar os documentos revisados e explicar os que permaneceram válidos.
- Conferir que cada link relativo resolve em sistema com distinção entre maiúsculas e minúsculas, que imagens e vídeos são versionáveis, que não há segredos nem artefatos de teste e que `git diff --check` não introduziu erros. Para arquivos históricos CRLF, verificar também com `git -c core.whitespace=cr-at-eol diff --check`. Conferir arquivos novos, que ainda não aparecem no diff comum.
- Atualizar [roteiro](../roteiro.md), especificação e índice com estado verdadeiro. Falhas de integridade, perda de save, vazamento entre contas, falta de caminho de vitória ou quebra do clássico impedem aprovação. Conservar o registro da falha e da revalidação. Separar resultados locais, hospedados e publicados.
