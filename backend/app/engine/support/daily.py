"""M12 - Daily challenge: pure rules (no SQL, no clock reads).

Audit: audits/reports/implementacoes/M12/README.md

One short mission a day with the same conditions for everyone on the same rules version: the
edition comes from the UTC date (days since 2026-01-01 modulo 4 picks the row), the seed is the
integer YYYYMMDD, the difficulty is always ``standard`` and no extra events or career perks apply.
Winning the challenge needs the base game won AND the day's extra goal. Points are computed once
on the server from the final state of the run.
"""

from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, Iterable, List, Optional

RULES_VERSION = "1"
EPOCH = date(2026, 1, 1)
DIFFICULTY = "standard"
MISSIONS = (
    {"code": "queue_control", "mode_id": "help_desk", "fact": "first_contact_closures", "minimum": 5},
    {"code": "decisive_clue", "mode_id": "technical_investigation", "fact": "first_try_hypotheses", "minimum": 2},
    {"code": "right_visit", "mode_id": "field_support", "fact": "first_time_visits", "minimum": 4},
    {"code": "service_sprint", "mode_id": "time_attack", "fact": "p1_all_on_time", "minimum": 1},
)


class DailyError(Exception):
    def __init__(self, code: str, status: int = 422, **params: Any):
        super().__init__(code)
        self.code = code
        self.status = status
        self.params = params

    def detail(self) -> Dict[str, Any]:
        return {"code": self.code, "params": self.params}


def edition(day: date) -> Dict[str, Any]:
    index = (day - EPOCH).days % len(MISSIONS)
    mission = MISSIONS[index]
    return {
        "challenge_id": f"{day.isoformat()}-{mission['code'].replace('_', '-')}-v{RULES_VERSION}",
        "date": day.isoformat(), "row": index, "code": mission["code"], "mode_id": mission["mode_id"],
        "seed": int(day.strftime("%Y%m%d")), "difficulty": DIFFICULTY, "rules_version": RULES_VERSION,
        "extra": {"fact": mission["fact"], "minimum": mission["minimum"]},
    }


def edition_from_id(challenge_id: str) -> Optional[Dict[str, Any]]:
    try:
        day = date.fromisoformat(challenge_id[:10])
    except ValueError:
        return None
    found = edition(day)
    return found if found["challenge_id"] == challenge_id else None


def next_change(now: datetime) -> datetime:
    tomorrow = (now.astimezone(timezone.utc) + timedelta(days=1)).date()
    return datetime(tomorrow.year, tomorrow.month, tomorrow.day, tzinfo=timezone.utc)


def score(tickets: Iterable[Dict[str, Any]], extra_met: bool) -> Dict[str, int]:
    """``max(0, 100 × closed within SLA + 25 × closed late + 200 × extra goal − 30 × reopenings)``."""
    in_sla = late = reopenings = 0
    for t in tickets:
        reopenings += int(t.get("refusals", 0))
        if t["status"] != "closed":
            continue
        if t["response_violated"] or t["resolution_violated"]:
            late += 1
        else:
            in_sla += 1
    points = max(0, 100 * in_sla + 25 * late + 200 * int(extra_met) - 30 * reopenings)
    return {"closed_in_sla": in_sla, "closed_late": late, "reopenings": reopenings, "points": points}


def settle(ed: Dict[str, Any], result: Dict[str, Any], tickets: List[Dict[str, Any]]) -> Dict[str, Any]:
    facts = result.get("facts") or {}
    measured = int(facts.get(ed["extra"]["fact"]) or 0)
    extra_met = measured >= ed["extra"]["minimum"]
    base_won = result.get("outcome") == "victory"
    parts = score(tickets, extra_met)
    return {"base_outcome": result.get("outcome", "defeat"), "base_won": base_won, "extra_value": measured,
            "extra_met": extra_met, "challenge_won": base_won and extra_met, "final_tick": result.get("finished_tick"),
            **parts}


def streak(official: List[Dict[str, Any]], today: date) -> int:
    """Consecutive UTC edition dates with an official challenge victory, ending today or yesterday."""
    won = {date.fromisoformat(r["date"]) for r in official if r.get("challenge_won")}
    day = today if today in won else today - timedelta(days=1)
    count = 0
    while day in won:
        count += 1
        day -= timedelta(days=1)
    return count


def ranking_key(row: Dict[str, Any]) -> tuple:
    return (-row["points"], -row["closed_in_sla"], row["reopenings"], row["final_tick"] or 10**6)
