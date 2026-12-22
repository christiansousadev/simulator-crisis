"""Record the reference decisions of the three Academy lessons for the browser tests.

Usage (from backend/): PYTHONPATH=".;tests" .venv/Scripts/python tests/record_academy_fixtures.py
The lessons have a fixed plan, so the same decisions win with any seed; the script checks that.
"""

import json
from pathlib import Path
from uuid import uuid4

from support_bot import play_field_tick, play_full, play_investigation_tick, play_tick

from app.engine.support.run import SupportRun

OUT = Path(__file__).resolve().parents[2] / "frontend" / "e2e" / "fixtures"
STRATEGY = {"academy_triage": play_tick, "academy_diagnosis": play_investigation_tick, "academy_visit": play_field_tick}


def record(mode_id: str, seed: int):
    run = SupportRun.create(mode_id, run_id=uuid4().hex, difficulty="intern", seed=seed, player_id="fixture")
    play_full(run, STRATEGY[mode_id])
    decisions = [{k: d[k] for k in ("tick", "action", "payload")} for d in run.data["decisions"]]
    return run.data["result"], decisions


if __name__ == "__main__":
    for mode_id in STRATEGY:
        result, decisions = record(mode_id, 1111)
        other, again = record(mode_id, 4242)
        assert result["outcome"] == other["outcome"] == "victory", (mode_id, result["objectives"])
        assert decisions == again, f"{mode_id}: decisions depend on the seed"
        (OUT / f"{mode_id.replace('_', '-')}.json").write_text(json.dumps(
            {"mode_id": mode_id, "final_tick": result["finished_tick"], "decisions": decisions}, indent=0), encoding="utf-8")
        print(mode_id, result["finished_tick"], len(decisions))
