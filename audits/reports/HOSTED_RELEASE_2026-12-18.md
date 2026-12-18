# IncidentZero · Validação para hospedagem por convite

**18 de dezembro de 2026** · Branch `feature/living-office-and-professional-polish`

O alvo desta entrega é uma publicação com acesso por convite em um servidor. A homologação usou Docker Desktop e Chromium em loopback, com TLS do Caddy e contas descartáveis. A instalação local mantém o fluxo sem login e o banco anterior. O [guia de publicação e recuperação](../../docs/HOSPEDAGEM.md) descreve os dois perfis e o procedimento de operação.

## O que mudou

- O modo hospedado valida a chave de acesso e escolhe a conta antes de encaminhar REST e WebSocket. Cada conta tem um motor, uma sequência aleatória, um SQLite e um diretório próprio para relatórios e entrevistas. O ID enviado pelo cliente só tem efeito dentro dessa conta.
- A sessão dura oito horas. A troca de login encerra a conexão anterior. O cookie exige HTTPS e o servidor valida a origem das escritas e da telemetria. O proxy mantém as portas do backend e da interface privadas. A PWA exclui autenticação e dados de jogo do cache de navegação.
- O escritório mantém cinco racks fixos. A sala já aparece equipada na entrada, antes da autenticação. O atalho B, a paleta de construção e as rotas de alteração de módulos foram retirados. O carregamento de partidas legadas conserva os efeitos do hardware existente.
- O build e a CI usam Node 24. O frontend usa Vite 8, Vitest 5 e o plugin PWA 2. O Workbox usa uma versão corrigida de `glob` por meio de uma substituição explícita no npm. O backend fixou Pillow 13.0.0 e certifi 2026.11.20.

## Ensaios executados

| Verificação | Resultado observado |
| --- | --- |
| Backend | Ruff e `pip check` aprovados. 161 testes passaram com 84,47% de cobertura. |
| Interface | ESLint, TypeScript e build aprovados. 803 testes do Vitest passaram. O ESLint local também encontrou sete avisos em arquivos de rascunho fora do Git. A verificação do código versionado passou sem avisos. |
| Dependências | `npm audit` retornou zero alertas. A consulta dos registros de versões no PyPI não retornou avisos ativos para os 41 pacotes fixados em produção e desenvolvimento. |
| Playwright local | 32 casos de jogo, HUD e galeria, mais quatro de evidência visual. A primeira rodada foi interrompida em um teste do HUD em português por uma recarga durante a edição. O caso passou na repetição. |
| PWA compilada | Dois testes passaram. Atualização do worker, abertura da interface offline, movimento contínuo da patrulha e movimento reduzido. A partida exige backend ativo. |
| HTTPS e WSS | Login de duas contas em contextos independentes, registro do worker, acesso ao escritório, telemetria, níveis de dificuldade diferentes, logout e negação de acesso cruzado. |
| Controle de sessão | Rejeição de chave incorreta, origem inválida, cookie revogado e caminho de aba anterior. Rotação de chave, sessão substituída, expiração e fechamento de WebSocket. |
| Persistência | Mesmo identificador de perfil em dois bancos, save privado, tentativa de carregar slot alheio, relatório isolado e reinício. |
| Recuperação | Cópia a frio dos dados, restauração em outro projeto Compose, dois bancos com `PRAGMA integrity_check = ok`. A primeira conta carregou o slot em pausa no nível inicial. A segunda continuou em caos sem acesso ao slot. O teste foi repetido após atualizar as dependências Python. |

A conexão local usou a raiz pública da autoridade do Caddy no processo Node e a chave pública do certificado de teste no Chromium. A instalação de certificados no Windows permaneceu intacta. A PWA registrou o worker com sucesso. Os serviços de teste foram desligados ao terminar.

O teste de campanha revelou uma luz duplicada quando o mesmo rack voltava a falhar durante a transição de recuperação. Um teste reproduziu a falha. A renderização agora prioriza o alerta ativo no mesmo quadro, antes da limpeza do efeito anterior.

## Evidência visual

A [galeria oficial](../../docs/screenshots/README.md) tem 34 imagens em 1600 × 1000, com 17 cenas por idioma. A [entrada em português](../../docs/screenshots/access-pt.png) e a [entrada em inglês](../../docs/screenshots/access.png) vieram do build hospedado. As demais cenas vieram da suíte local com banco temporário. Também foram renovados 91 registros JPEG e três vídeos WebM na [pasta de evidências](./visual-polish-and-living-office/evidence/). A [auditoria visual](./VISUAL_POLISH_AND_LIVING_OFFICE_AUDIT.md) preserva o histórico de desempenho e explica as sequências gravadas.

## Limites da decisão

A validação cobre dois jogadores simultâneos. Não houve ensaio de capacidade em escala, DNS público, emissão de certificado público ou publicação em servidor externo. Para abrir o acesso, configure o domínio dedicado e verifique o HTTPS externo, a capacidade e a rotina de backups. A versão atual usa um único worker, sem replicação ou failover. O acesso é por chave entregue pelo operador. O auditor externo permanece desligado. A análise de dependências reflete os avisos disponíveis na data da verificação.
