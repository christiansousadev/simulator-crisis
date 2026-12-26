# Publicação do IncidentZero por convite

O perfil online atende um grupo pequeno em um servidor com Docker Compose. Cada chave abre a partida de uma conta. O perfil local continua em `docker-compose.yml` e usa o banco local anterior. Mantenha as duas instalações separadas.

## Primeira publicação

1. Aponte o DNS de um domínio dedicado para a máquina. Libere TCP 80 e 443 para o Caddy. Mantenha o Docker, o backend e o Nginx privados. Para uma validação local use `PUBLIC_DOMAIN=localhost` e `BIND_IP=127.0.0.1`. O Caddy usa uma autoridade local nesse caso.
2. Na raiz do projeto, crie uma chave por pessoa. Cada comando exibe a chave uma vez. Entregue-a por canal privado. O diretório `deploy/accounts` guarda apenas os hashes. Não reutilize nomes de contas antigas para outras pessoas.
3. Em um shell POSIX, substitua o domínio abaixo pelo domínio real. Em produção mantenha as portas padrão. Use um nome de projeto estável para conservar os volumes.

```sh
python3 backend/app/invite.py operador1
python3 backend/app/invite.py operador2
export COMPOSE_FILE=compose.hosted.yml COMPOSE_PROJECT_NAME=incidentzero-online
export PUBLIC_DOMAIN=jogo.example.org BIND_IP=0.0.0.0
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
```

Abra o endereço HTTPS em dois perfis do navegador. Verifique se as chaves iniciam partidas independentes, se o relógio de uma não avança ao jogar na outra e se a tela de entrada reaparece após sair. O caminho público `/api/session/state` deve responder 404. Valide o certificado pelo navegador externo e configure monitoração de HTTPS, espaço em disco, memória, CPU e saúde dos contêineres. Antes de ampliar os convites, teste a carga esperada no hardware de destino.

## Contas e dados

- A chave é reutilizável e dá acesso integral à conta. Para substituí-la execute `python3 backend/app/invite.py operador1 --rotate` e reinicie o backend com `docker compose restart backend`. Para suspender uma conta mova o arquivo correspondente para fora do diretório de contas e reinicie o backend. Preserve ao menos uma conta ativa.
- Cada conta mantém um processo de simulação lógico dentro do único worker, com banco SQLite, relatórios e entrevistas em `/app/data/<conta>/`. O modo online usa uma empresa por conta. O perfil local preserva o menu de empresas. Progresso da academia e tutorial são separados por conta no navegador. Som, idioma e preferências visuais são do dispositivo.
- Uma sessão dura até oito horas. Um novo login da mesma conta encerra o anterior. A saída pelo menu e a expiração pausam a operação. Fechar a aba sem pausar pode deixar o relógio correndo. Reiniciar o backend invalida as sessões e retoma os jogos em pausa.
- A integração externa com IA permanece desligada no Compose online. Proteja os backups e o diretório de convites com permissões restritas e criptografia no armazenamento. Evite registrar corpos de requisição ou cookies no proxy.

## Cópia consistente e recuperação

Use o mesmo ambiente de shell da publicação. Reserve uma janela de manutenção para garantir que o banco e as entrevistas estejam no mesmo ponto. Guarde o backup fora do servidor com controle de acesso e registre a revisão do código. Repita o ensaio de recuperação periodicamente.

```sh
umask 077
backup="$PWD/deploy/backups/$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$backup/data"
docker compose stop
docker compose cp backend:/app/data/. "$backup/data/"
cp -R deploy/accounts "$backup/accounts"
git rev-parse HEAD > "$backup/revision"
docker compose up -d --wait
```

Restaure em um **projeto novo**, com volume vazio, usando a revisão salva. A origem permanece preservada. No mesmo servidor escolha portas livres e publique apenas em loopback para a conferência.

```sh
export COMPOSE_PROJECT_NAME=incidentzero-recovery
export PUBLIC_DOMAIN=localhost BIND_IP=127.0.0.1 HTTP_PORT=29080 HTTPS_PORT=29443
export INVITE_DIR="$backup/accounts"
docker compose create --build backend
docker compose cp "$backup/data/." backend:/app/data/
docker compose up -d --build --wait
docker compose exec -T backend python - <<'PY'
from pathlib import Path
import sqlite3
files = list(Path("/app/data").glob("*/game.db"))
assert files
for path in files:
    with sqlite3.connect(path.as_uri() + "?mode=ro", uri=True) as db:
        assert db.execute("pragma integrity_check").fetchall() == [("ok",)]
    print(path.parent.name, "ok")
PY
```

Entre com contas de teste, confira os slots e carregue um deles em pausa. Confirme que os relatórios pertencem às contas corretas. Para retornar à versão anterior, mantenha o volume atual intacto e use a revisão e o backup correspondentes em outra instalação. Nunca execute `down -v` na instalação que contém os saves.

## Homologação da expansão

O `compose.hosted.yml` define `ENVIRONMENT=production`. A edição diária usa a data UTC do servidor. O ambiente hospedado ignora a data, as sementes e os intervalos de teste. Os convites da homologação pertencem a contas descartáveis.

O roteiro `frontend/scripts/check-hosted.mjs` abre dois navegadores, avalia os dez jogos da expansão, repete um comando e verifica a separação por conta de slots, sessões, tentativa diária e carreira. O primeiro slot recebe a missão clássica e o segundo guarda a Central. Após copiar os dados para um projeto vazio, execute `node scripts/check-hosted.mjs --restored` em `frontend/` com os mesmos convites de teste e a CA do projeto restaurado. O segundo ensaio verifica o bloqueio de restauração durante a tentativa oficial, abandona a tentativa de teste, carrega os dois slots pausados e confere o progresso das carreiras. A [auditoria de 26/12](../audits/reports/PROFESSIONAL_GAME_MENU_REDESIGN_AUDIT.md#verification-results) distingue a verificação de hospedagem da restauração feita em 22/12.

## Limites da versão

Um worker Uvicorn e um único servidor mantêm as sessões em memória. Não há cadastro aberto, recuperação de chave por e-mail, alta disponibilidade ou replicação entre servidores. O teste de CI usa duas contas descartáveis e executa `frontend/scripts/check-hosted.mjs` contra o endereço local. Esse script reinicia as partidas de teste. Nunca o execute com dados reais.
