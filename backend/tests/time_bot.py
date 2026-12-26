"""M09 time attack strategies built on the help desk reference player (valid commands only)."""

from typing import Callable, Iterable, Optional

from support_bot import play_tick

from app.engine.support.modes.time_attack import wave_of
from app.engine.support.run import SupportRun


def play_time_tick(run: SupportRun, *, hold_last_wave_until: Optional[int] = None,
                   skip_reports: Iterable[str] = ()) -> None:
    """The reference player of M01. ``hold_last_wave_until`` leaves the 10:50 wave untouched until
    that tick; ``skip_reports`` never touches tickets with those reports (losing lines)."""
    skip = set(skip_reports)
    hidden = [t for t in run.data["tickets"] if t["report_id"] in skip
              or (hold_last_wave_until is not None and run.tick < hold_last_wave_until and wave_of(t) == 3)]
    if not hidden:
        play_tick(run, breaks=False)
        return
    saved = run.data["tickets"]
    run.data["tickets"] = [t for t in saved if t not in hidden]
    try:
        play_tick(run, breaks=False)
    finally:
        run.data["tickets"] = saved


def strategy(**kwargs) -> Callable[[SupportRun], None]:
    return lambda run: play_time_tick(run, **kwargs)
