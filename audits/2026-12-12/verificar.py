"""Revalidação local da auditoria de 12/12/2026.

Execute em processo novo com o Python e as dependências de teste do backend.
A sonda grava somente revalidacao.jsonl ao lado deste arquivo. O SQLite, todos
os relatórios, a cobertura e o subprocesso pytest usam uma área temporária.
A amostra de campanhas é um ensaio sintético, sem participantes humanos.
"""

import asyncio
import hashlib
import json
import os
import random
import re
import shutil
import subprocess
import sys
from pathlib import Path
from statistics import mean
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SID = "incidentzero-alpha"
REGISTROS = []


def mostra(caso, **dados):
    registro = json.dumps({"caso": caso, **dados}, ensure_ascii=False, sort_keys=True)
    REGISTROS.append(registro)
    print(registro, flush=True)


def verificar(destino):
    if any(m == "app" or m.startswith("app.") for m in sys.modules):
        raise RuntimeError("Use um processo Python novo para garantir o isolamento.")
    url = f"sqlite:///{(destino / 'dados.db').as_posix()}"
    os.environ.update(
        DATABASE_URL=url, AUDITS_DIR=str(destino / "audits"), LLM_API_KEY="", LLM_API_BASE_URL="",
        TEMP=str(destino), TMP=str(destino), TMPDIR=str(destino),
        COVERAGE_FILE=str(destino / ".coverage"), PYTHONDONTWRITEBYTECODE="1",
    )
    shutil.copytree(ROOT / "audits" / "templates", destino / "audits" / "templates")
    sys.path.insert(0, str(ROOT / "backend"))
    sys.dont_write_bytecode = True
    random.seed(20261212)

    import httpx
    from fastapi.testclient import TestClient
    from sqlalchemy.exc import OperationalError

    from app.api.v1 import audits
    from app.core.config import settings
    from app.core.database import SessionLocal
    from app.core.database import engine as banco
    from app.engine import dilemmas, formulas
    from app.engine.offline_auditor import respond
    from app.engine.simulator import (
        DIFFICULTY_PRESETS,
        MAX_CONCURRENT_INCIDENTS,
        VICTORY_TICK_THRESHOLD,
        SimulationEngine,
    )
    from app.main import app, run_database_migrations
    from app.models.archived_ledger import ArchivedAuditLedger
    from app.models.audit import AuditLog
    from app.models.career import CareerRecord
    from app.models.incident import Incident
    from app.models.session import GameSession
    from tests.test_integrity import play_month

    if Path(banco.url.database).resolve() != destino / "dados.db":
        raise RuntimeError("O SQLite em uso não é o temporário.")
    run_database_migrations()

    def reabrir():
        return SimulationEngine(session_id=SID)

    def conta(modelo, **filtro):
        with SessionLocal() as db:
            return db.query(modelo).filter_by(**filtro).count()

    def fase(inc):
        with SessionLocal() as db:
            return db.get(Incident, inc).status

    def economia(nome, saldo):
        # Melhor saldo alcançável por reputação. Hipótese otimista de CAB sempre favorável.
        cenarios = {50: saldo}
        custo = formulas.effective_passive_burn(100)
        receita = formulas.SANDBOX_CONTRACT_INCOME + formulas.SANDBOX_SLA_BONUS
        sem_cab = saldo + VICTORY_TICK_THRESHOLD * (receita - custo)
        for tick in range(1, VICTORY_TICK_THRESHOLD + 1):
            cenarios = {rep: v + receita - custo for rep, v in cenarios.items() if v + receita > custo}
            if not cenarios:
                mostra("economia", modo=nome, quebra=tick)
                return
            if tick % formulas.CAB_DILEMMA_MIN_INTERVAL_TICKS or tick == VICTORY_TICK_THRESHOLD:
                continue
            proximos = {}
            for rep, v in cenarios.items():
                for item in dilemmas.DILEMMA_POOL:
                    if not item.get("min_reputation", 0) <= rep <= item.get("max_reputation", 100):
                        continue
                    for opcao in item["choices"]:
                        nova = formulas.clamp_percentage(rep + opcao.get("reputation_delta", 0))
                        proximos[nova] = max(proximos.get(nova, 0), v + opcao["budget_delta"])
            cenarios = proximos
        mostra(
            "economia", modo=nome, ticks=VICTORY_TICK_THRESHOLD, custo_por_tick=custo,
            receita_com_sla_cheio=receita, saldo_sem_cab=sem_cab, saldo_maximo=max(cenarios.values()),
        )

    for nome, preset in DIFFICULTY_PRESETS.items():
        economia(nome, preset["starting_budget"])

    async def ensaios():
        sim = reabrir()

        def zerar(cenario=None):
            sim.reset(scenario_id=cenario)
            sim.pause()

        def tutorial():
            return sim.spawn_tutorial_incident()["incident"]["id"]

        zerar("deployment_rollback")
        evento = "DEPLOYMENT_REGRESSION_DETECTED"
        mostra(
            "abertura",
            ram=sum(a["event_type"] == evento for a in sim.audit_logs),
            sqlite=conta(AuditLog, event_type=evento),
            incidentes=len(sim.incidents),
        )
        sim.current_tick = 1
        sim._persist_snapshot()
        antes = [s["id"] for s in sim.services if s["status"] == "degraded"]
        sim = reabrir()
        mostra(
            "retomada_deploy",
            antes=antes,
            depois=[s["id"] for s in sim.services if s["status"] == "degraded"],
        )

        for incidente in list(sim.incidents):
            sim.acknowledge_incident(incidente["id"])
            sim.submit_triage(incidente["id"], incidente["root_cause_line_id"])
            if not sim.apply_mitigation("rollback", incidente["service_id"])["success"]:
                raise RuntimeError("Falha ao resolver a regressão")
            sim.current_tick += formulas.find_mitigation("rollback")["cooldown_ticks"]
            sim.active_scenario.elapsed_ticks = sim.current_tick
        sim._persist_snapshot()
        sim = reabrir()
        sim.active_scenario.elapsed_ticks = sim.active_scenario.duration_ticks
        mostra(
            "metas_deploy", tick=sim.active_scenario.elapsed_ticks,
            metas={m["id"]: m["done"] for m in sim.active_scenario.objectives()},
            recuperacao=sim.active_scenario.snapshot_extra()["restored_at"],
        )

        zerar("ransomware_infiltration")
        acao = sim.apply_mitigation("circuit_breaker", "srv-notify")
        cenario = sim.active_scenario
        cenario.elapsed_ticks = 4
        cenario.on_tick()
        mostra(
            "isolamento_no_jogo",
            aceito=acao["success"],
            isolados=sorted(cenario.quarantined_service_ids),
            afetados=sorted(cenario.infected_service_ids),
        )

        zerar()
        inc = tutorial()
        sim.current_tick = 2
        sim._persist_snapshot()
        dados_antigos = sim._build_snapshot_kwargs()
        sim.acknowledge_incident(inc)
        ack = fase(inc)
        sim._persist_snapshot_data(*dados_antigos)
        mostra(
            "ordem_forcada",
            apos_ack=ack,
            apos_gravacao_atrasada=fase(inc),
            eventos_ack=conta(AuditLog, event_type="INCIDENT_ACKNOWLEDGED"),
        )

        zerar()
        inc = tutorial()
        sim.current_tick = 3
        sim.throttle_service("srv-notify")
        sim.post_status_update(inc, "investigating")
        sim._persist_snapshot()
        ate = sim.incidents[0].get("throttled_until_tick")
        sim = reabrir()
        mostra(
            "retomada_throttle",
            antes=ate,
            depois=sim.incidents[0].get("throttled_until_tick"),
            repeticao_aceita=sim.throttle_service("srv-notify")["success"],
            republicacao_aceita=sim.post_status_update(inc, "investigating")["success"],
        )
        sim._persist_snapshot()
        with SessionLocal() as db:
            db.get(GameSession, SID).schema_version = 999
            db.commit()
        sim = reabrir()
        antes = conta(Incident, id=inc)
        zerar()
        mostra("quarentena_snapshot", apos_reabrir=antes, apos_novo_reset=conta(Incident, id=inc))

        inc = tutorial()
        sim._persist_snapshot()
        sim = reabrir()
        mostra("retomada_tick_zero", restantes=conta(Incident, id=inc))

        with patch("app.engine.simulator.random.random", return_value=0.0):
            sim._evaluate_random_failures()
        mostra("limite_forcado", limite=MAX_CONCURRENT_INCIDENTS, abertos=len(sim.incidents))
        zerar()
        sim.current_tick = sim.next_dilemma_tick
        sim._evaluate_cab_dilemma()
        await sim.flush_pending_broadcasts()
        mostra(
            "cab_sem_cliente",
            ativo=bool(sim.active_dilemma),
            oferta_no_estado=sim.active_dilemma["id"]
            in json.dumps(sim.get_state_payload().get("active_dilemma")),
        )
        oferta = sim.get_state_payload()["active_dilemma"]
        sim._persist_snapshot()
        sim = reabrir()
        mesma = sim.get_state_payload()["active_dilemma"] == oferta
        sim.current_tick = oferta["expires_at_tick"]
        sim._evaluate_cab_dilemma()
        mostra(
            "prazo_cab", mesma_oferta=mesma, expirou=sim.active_dilemma is None,
            proxima_preservada=reabrir().next_dilemma_tick == sim.next_dilemma_tick,
        )
        zerar()

        entregue = []

        class Cliente:
            async def send_json(self, dados):
                sim.disconnect_client(self)

        class Observador:
            async def send_json(self, dados):
                entregue.append(dados["type"])

        sim.active_websockets.update((Cliente(), Observador()))
        await sim.broadcast_state()
        mostra(
            "saida_durante_envio", erro=None, restantes=len(sim.active_websockets),
            recebeu=entregue == ["TICK_BROADCAST"],
        )
        sim.active_websockets.clear()

        for rodada in (1, 2):
            zerar()
            sim.load_custom_scenario(
                # A dívida inicial zero libera uma conquista só na primeira partida.
                {"duration_ticks": 10, "budget_floor": 0, "hazard_multiplier": 0,
                 "starting_tech_debt": 0, "chaos_injections": []}
            )
            inicial = sim.prestige_points
            sim.is_running = True
            for _ in range(10):
                sim.current_tick += 1
                sim._update_simulation_tick()
            sim._persist_snapshot()
            with SessionLocal() as db:
                valores = sorted(r.prestige_earned for r in db.query(CareerRecord))
            mostra(
                "prestigio",
                rodada=rodada,
                estado=sim.status,
                inicial=inicial,
                final=sim.prestige_points,
                ganho_partida=sim.run_prestige,
                registros=valores,
                mensal="soc2_type_ii_certified" in sim.achievements_unlocked,
            )
        antes = conta(ArchivedAuditLedger)
        eventos = conta(AuditLog, session_id=SID)
        sim = reabrir()
        mostra(
            "retomada_terminal",
            eventos_antes=eventos,
            eventos_depois=conta(AuditLog, session_id=SID),
            novos_arquivos=conta(ArchivedAuditLedger) - antes,
        )

    asyncio.run(ensaios())
    with TestClient(app) as c:
        c.post("/api/session/reset", json={"player_id": "perfil-a"})
        c.post("/api/session/pause")
        sim = app.state.engine
        antes = sim.player_id
        with c.websocket_connect("/ws/telemetry?player_id=perfil-b") as ws:
            ws.receive_json()
        mostra("observador", antes=antes, depois=sim.player_id)
        c.post("/api/tutorial/incident").raise_for_status()
        inc = sim.incidents[0]["id"]
        saldo = sim.budget
        assert sim.throttle_service("srv-notify")["success"]
        assert sim.apply_mitigation("rollback", "srv-notify")["success"]
        rota = f"/api/audits/postmortem/{inc}"
        resposta = c.get(rota)
        resposta.raise_for_status()
        pdf = c.get(rota + "/export-pdf")
        mostra(
            "dossie",
            debito=saldo - sim.budget,
            total=re.search(r"Total Attributed[^$]+\$([0-9.,]+)", resposta.json()["markdown"])[1],
            cabecalho_pdf=pdf.status_code == 200 and pdf.content.startswith(b"%PDF-"),
        )
        c.post("/api/session/reset")
        c.post("/api/session/pause")
        with SessionLocal() as db:
            arq = db.query(ArchivedAuditLedger).order_by(ArchivedAuditLedger.archived_at.desc()).first()
            mostra(
                "arquivo",
                incidentes=arq.incident_count,
                eventos=json.loads(arq.summary_json)["events_by_type"],
            )
        c.post("/api/tutorial/incident").raise_for_status()
        saldo = sim.budget
        antiga = c.post("/api/mitigations/execute", json={
            "action_id": "rollback", "service_id": "srv-notify", "incident_id": inc,
        })
        mostra(
            "janela_antiga", http=antiga.status_code, saldo_inalterado=sim.budget == saldo,
            novo_incidente_aberto=len(sim.incidents) == 1 and sim.incidents[0]["id"] != inc,
        )
        config = {
            "duration_ticks": 10, "hazard_multiplier": 0, "budget_floor": 0, "starting_budget": 24000,
            "chaos_injections": [{"at_tick": 0, "service_id": "srv-notify"}],
        }
        resposta = c.post("/api/scenarios/custom/load?difficulty=intern&player_id=perfil-a", json=config)
        reinicio = c.post("/api/session/reset", json={"scenario_id": "custom"})
        c.post("/api/session/pause").raise_for_status()
        mostra(
            "replay_custom",
            inicio=resposta.status_code,
            reinicio=reinicio.status_code,
            configuracao_preservada=all(sim.active_scenario.config.get(k) == v for k, v in config.items()),
            dificuldade=sim.difficulty, saldo=sim.budget, incidentes=len(sim.incidents),
        )

        sim.purchased_upgrade_ids.add("apm_tracing")
        sim.hire_engineer("gateway", "srv-notify")
        sim.current_tick = 4
        sim.traffic_factor = formulas.circadian_traffic_factor(sim.current_tick)
        sim.throttle_service("srv-notify")
        exibido = sim.public_incidents()[0]
        sim._apply_budget_burn()
        mostra(
            "telemetria", multa_em=exibido["ticks_to_breach"],
            taxa_exibida=exibido["surcharge_per_tick"],
            taxa_cobrada=round(sim.incidents[0]["accrued_surcharge"], 2),
        )
        local = "http://127.0.0.1:45127"
        def origem(valor):
            return c.get("/api/health", headers={"Origin": valor}).headers.get("access-control-allow-origin")
        mostra("origens", local=origem(local) == local, externa=origem("https://externa.invalid") is not None)

    defesa = "Priorizei o cliente porque havia risco ao SLA e conferi os logs da ocorrência."
    for inicio, resposta in [("Oi", defesa), (defesa, "Oi")]:
        dados = {"mtta_ticks": 7}
        historico = [{"role": "player", "content": inicio}]
        pergunta = respond(dados, historico)["reply"]
        historico.extend([{"role": "auditor", "content": pergunta}, {"role": "player", "content": resposta}])
        mostra(
            "entrevista", defesa_na_resposta=resposta == defesa, veredito=respond(dados, historico)["verdict"]
        )
    async def provedor_simulado():
        papeis = []

        def resposta_http(req):
            papeis.extend(m["role"] for m in json.loads(req.content)["messages"])
            return httpx.Response(503)

        cliente = httpx.AsyncClient(transport=httpx.MockTransport(resposta_http))
        with (
            patch.object(settings, "LLM_API_KEY", "mock"),
            patch.object(settings, "LLM_API_BASE_URL", "https://provedor.invalid/chat"),
            patch.object(audits.httpx, "AsyncClient", return_value=cliente),
        ):
            retorno = await audits._invoke_auditor_llm(dados, historico)
        mostra("provedor_simulado", papeis=papeis, origem=retorno["source"], motivo=retorno["offline_reason"])

    asyncio.run(provedor_simulado())
    with patch("app.main.command.upgrade", side_effect=OperationalError("SQLITE_BUSY", {}, Exception("locked"))):
        try:
            run_database_migrations()
        except RuntimeError as erro:
            mostra("migracao_interrompida", preservacao="preserve" in str(erro).lower())
        else:
            raise RuntimeError("A migração simulada deveria informar a falha")

    async def campanhas():
        sim = reabrir()
        for modo in DIFFICULTY_PRESETS:
            resultados = []
            for semente in [*range(20), 42]:
                sim.reset(player_id=f"sonda-{modo}-{semente}", difficulty=modo)
                sim.pause()
                await asyncio.sleep(0)
                if semente == 42:
                    # Cada comando grava no SQLite temporário, como na suíte de integração.
                    play_month(sim, semente)
                    sim._persist_snapshot()
                    mostra(
                        "campanha_persistida", modo=modo, semente=semente, tick=sim.current_tick,
                        estado=sim.status, saldo=round(sim.budget, 2), sla=round(sim.sla_percentage, 4),
                        resolvidos=sim._resolved_incident_count,
                    )
                else:
                    # A amostra usa as mesmas regras de jogo, agrupando os comandos em uma
                    # transação por partida para não medir o custo de disco a cada clique.
                    with sim._write_unit() as db:
                        db.autoflush = True
                        play_month(sim, semente)
                    resultados.append((sim.status == "victory", sim.current_tick, sim.budget,
                                       sim._resolved_incident_count, sim.sla_percentage))
            vitorias, ticks, saldos, resolvidos, slas = zip(*resultados, strict=True)
            mostra(
                "amostra_campanhas", modo=modo, sementes=[0, 19], partidas=len(resultados),
                vitorias=sum(vitorias), media_ticks=mean(ticks), media_saldo=round(mean(saldos), 2),
                media_resolvidos=mean(resolvidos), media_sla=round(mean(slas), 4),
                atraso_resposta_ticks=1, primeiro_cab=50,
            )

        sim.reset(player_id="sentinela")
        sim.pause()
        sim.current_tick = 42
        sim.spawn_tutorial_incident()
        sim._persist_snapshot()

    asyncio.run(campanhas())
    banco.dispose()
    caminho = destino / "dados.db"
    antes = hashlib.sha256(caminho.read_bytes()).digest()
    subprocess.run(
        [sys.executable, "-B", "-m", "pytest", "-p", "no:cacheprovider", "-q",
         "tests/test_engine_features.py::test_difficulty_preset_sets_starting_budget_on_init"],
        cwd=ROOT / "backend", stdout=sys.stderr, check=True,
    )
    depois = hashlib.sha256(caminho.read_bytes()).digest()
    with SessionLocal() as db:
        partida = db.get(GameSession, SID)
        mostra(
            "sentinela", sha256_igual=antes == depois, dono=partida.player_id, tick=partida.current_tick,
            incidentes=db.query(Incident).filter_by(session_id=SID).count(),
        )
    banco.dispose()


if __name__ == "__main__":
    with TemporaryDirectory(prefix="iz-verificacao-") as pasta:
        verificar(Path(pasta).resolve())
    Path(__file__).with_name("revalidacao.jsonl").write_text("\n".join(REGISTROS) + "\n", encoding="utf-8")
