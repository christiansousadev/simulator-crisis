"""Sondas de auditoria do IncidentZero, revisão f66610a.

Execute com o Python do backend. Os dados são sintéticos. O SQLite e os
relatórios ficam num diretório temporário. Não inicia servidor de rede.
Os valores impressos são observações, não resultados esperados de uma suíte.
"""

import asyncio
import json
import os
import random
import re
import shutil
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[2]
SID = "incidentzero-alpha"


def mostra(caso, **dados):
    print(json.dumps({"caso": caso, **dados}, ensure_ascii=False, sort_keys=True))


def verificar(destino):
    if any(m == "app" or m.startswith("app.") for m in sys.modules):
        raise RuntimeError("Use um processo Python novo para garantir o isolamento.")
    url = f"sqlite:///{(destino / 'dados.db').as_posix()}"
    os.environ.update(
        DATABASE_URL=url, AUDITS_DIR=str(destino / "audits"), LLM_API_KEY="", LLM_API_BASE_URL=""
    )
    shutil.copytree(ROOT / "audits" / "templates", destino / "audits" / "templates")
    sys.path.insert(0, str(ROOT / "backend"))
    sys.dont_write_bytecode = True
    random.seed(20261212)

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
    from fastapi.testclient import TestClient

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
        for tick in range(1, VICTORY_TICK_THRESHOLD + 1):
            cenarios = {rep: v - custo for rep, v in cenarios.items() if v > custo}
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
        mostra("economia", modo=nome, saldo_maximo=max(cenarios.values()))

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
        sim._persist_snapshot()
        ate = sim.incidents[0].get("throttled_until_tick")
        sim = reabrir()
        mostra(
            "retomada_throttle",
            antes=ate,
            depois=sim.incidents[0].get("throttled_until_tick"),
            repeticao_aceita=sim.throttle_service("srv-notify")["success"],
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
        zerar()

        class Cliente:
            async def send_text(self, texto):
                sim.disconnect_client(self)

        sim.active_websockets.add(Cliente())
        try:
            await sim.broadcast_state()
        except RuntimeError as erro:
            mostra("saida_durante_envio", erro=str(erro))
        else:
            mostra("saida_durante_envio", erro=None)

        for rodada in (1, 2):
            zerar()
            sim.load_custom_scenario(
                {"duration_ticks": 10, "budget_floor": 0, "hazard_multiplier": 0, "chaos_injections": []}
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
        resposta = c.post(
            "/api/scenarios/custom/load",
            json={"duration_ticks": 10, "hazard_multiplier": 0, "budget_floor": 0},
        )
        mostra(
            "replay_custom",
            inicio=resposta.status_code,
            reinicio=c.post("/api/session/reset", json={"scenario_id": "custom"}).status_code,
        )

    defesa = "Priorizei o cliente porque havia risco ao SLA e conferi os logs da ocorrência."
    for inicio, resposta in [("Oi", defesa), (defesa, "Oi")]:
        dados = {"mtta_ticks": 7}
        historico = [{"role": "player", "content": inicio}]
        pergunta = respond(dados, historico)["reply"]
        historico.extend([{"role": "auditor", "content": pergunta}, {"role": "player", "content": resposta}])
        mostra(
            "entrevista", defesa_na_resposta=resposta == defesa, veredito=respond(dados, historico)["verdict"]
        )
    banco.dispose()


if __name__ == "__main__":
    with TemporaryDirectory(prefix="iz-verificacao-") as pasta:
        verificar(Path(pasta).resolve())
