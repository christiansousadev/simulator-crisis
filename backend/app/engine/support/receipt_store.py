"""Durable command replay and monotonic revisions for restorable support games."""

import json

from sqlalchemy import func, select

from app.engine.support.run import SupportError, SupportRun, command_hash
from app.models.support_record import SupportCommandReceipt


def next_timeline(db, block: dict, seen: int) -> None:
    """Reserve a revision beyond every branch, including a previous load with no new commands."""
    owner = {"player_id": block["player_id"], "run_id": block["run_id"]}
    high = db.scalar(select(func.max(SupportCommandReceipt.revision)).filter_by(**owner)) or 0
    saved = block["revision"]
    revision = max(saved, seen, high) + 1
    if revision > saved + 1:
        # Keep the discarded range even when this branch is itself saved and restored.
        block.setdefault("discarded_revisions", []).append([saved + 1, revision - 1])
    block["revision"] = revision
    db.add(SupportCommandReceipt(**owner, revision=revision))


def execute(db, run: SupportRun, *, command_id: str, run_id: str, expected_revision: int,
            action: str, payload: dict) -> dict:
    """Execute one decision or replay an earlier receipt without repeating any effects."""
    if run.run_id != run_id:
        raise SupportError("run_not_active")
    owner = {"player_id": run.data["player_id"], "run_id": run_id}
    cached = command_id in run.data["receipts"]
    if not cached:
        stored = db.scalar(select(SupportCommandReceipt).filter_by(**owner, command_id=command_id))
        if stored is not None:
            if stored.revision > run.revision or any(
                    first <= stored.revision <= last for first, last in run.data.get("discarded_revisions", [])):
                raise SupportError("stale_revision", revision=run.revision)
            record = json.loads(stored.receipt_json)
            if record["hash"] != command_hash(action, payload, expected_revision):
                raise SupportError("command_conflict")
            return record["receipt"]
    receipt = run.command(command_id=command_id, run_id=run_id, expected_revision=expected_revision,
                          action=action, payload=payload)
    if not cached:
        db.add(SupportCommandReceipt(**owner, revision=receipt["revision"], command_id=command_id,
                                    receipt_json=json.dumps(run.data["receipts"][command_id])))
    return receipt
