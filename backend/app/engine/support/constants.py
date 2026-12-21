"""Shared constants of the IT support games (contracts B01 and B02 in implementacoes/base/).

The classic SRE simulation keeps one virtual hour per tick. Support games use a finer clock:
one tick is five virtual minutes and, at 1x, six real seconds.
"""

from typing import Dict, Tuple

# version of the ``runtime_json.support`` block. Independent from the global save format
# (GameSession.schema_version) so the classic saves never need a migration because of it.
SUPPORT_BLOCK_VERSION = 1

TICK_MINUTES = 5
# real seconds per support tick at 1x. 2x -> 3 s, 5x -> 1.2 s (tick_rate_seconds scales it)
SUPPORT_TICK_SECONDS = 6.0
SHIFT_TICKS = 96
DAY_START_MINUTE = 8 * 60

# (first response, final confirmation) deadlines in ticks counted from the opening, per effective
# priority (B02). Crisis games (M08/M10) register their own 1/8 P1 limits at creation.
PRIORITY_DEADLINES: Dict[str, Tuple[int, int]] = {
    "P1": (1, 6),
    "P2": (2, 12),
    "P3": (4, 24),
    "P4": (8, 48),
}
PRIORITIES = ("P1", "P2", "P3", "P4")

# the eight ticket states of B02
TICKET_STATUSES = (
    "new",
    "triaged",
    "waiting_user",
    "assigned",
    "in_progress",
    "waiting_external",
    "resolved",
    "closed",
)
OPEN_STATUSES = frozenset(TICKET_STATUSES) - {"closed"}

TIERS = ("N1", "N2", "N3")
TIER_RANK = {"N1": 1, "N2": 2, "N3": 3}

DIFFICULTIES = ("intern", "standard", "chaos")
VARIANTS = ("standalone", "career", "daily_challenge")

# energy rules (B03)
ENERGY_MAX = 100
TIRED_THRESHOLD = 20  # strictly below adds one tick to a new task
BREAK_TICKS = 3
BREAK_RECOVERY_PER_TICK = 12

# CSAT deductions (B02)
CSAT_LATE_RESPONSE = 15
CSAT_LATE_CLOSURE = 25
CSAT_REFUSAL = 10
CSAT_BAD_ESCALATION = 5

# bounded collections kept in the persisted block
RECEIPT_LIMIT = 400
PUBLIC_EVENT_LIMIT = 60


def clock_minute(tick: int, start_minute: int = DAY_START_MINUTE) -> int:
    """Minutes since midnight shown for a support tick (wraps after 24 h)."""
    return (start_minute + TICK_MINUTES * tick) % 1440
