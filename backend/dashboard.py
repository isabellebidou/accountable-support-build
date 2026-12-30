"""Numbers for the dashboard, worked out from the tickets table."""

from datetime import datetime, timedelta, timezone
from statistics import median

from sqlalchemy import Engine, select

from . import db
from .db import tickets

WEEKS = 14  # GUESS: the docs give no range. 14 weeks covers the 90 days of sample data.

# The SLA targets from docs/intent.md (feature 3), in hours: (first reply, solve).
# Kept here so the dashboard works on its own. Once feature 3 merges, this
# should import its targets instead of repeating them.
SLA_HOURS = {
    "Urgent": (1, 4),
    "High": (4, 24),
    "Normal": (8, 72),
    "Low": (24, 168),
}


def parse(iso: str | None) -> datetime | None:
    return datetime.fromisoformat(iso) if iso else None


def week_start(dt: datetime) -> datetime:
    """Midnight UTC on the Monday of dt's week. GUESS: weeks start on Monday, in UTC."""
    d = dt.astimezone(timezone.utc)
    return (d - timedelta(days=d.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)


def hours_between(a: datetime, b: datetime) -> float:
    return (b - a).total_seconds() / 3600


def build(engine: Engine, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    with engine.connect() as conn:
        rows = conn.execute(
            select(
                tickets.c.priority, tickets.c.status, tickets.c.created_at,
                tickets.c.first_answered_at, tickets.c.solved_at,
            )
        ).all()

    first_week = week_start(now) - timedelta(weeks=WEEKS - 1)
    starts = [first_week + timedelta(weeks=i) for i in range(WEEKS)]
    volume = {s: 0 for s in starts}
    reply_hours: dict[str, list[float]] = {p: [] for p in db.PRIORITIES}
    solve_hours: dict[str, list[float]] = {p: [] for p in db.PRIORITIES}
    breaches = {p: {"first_reply": 0, "solve": 0, "tickets": 0} for p in db.PRIORITIES}
    breached_total = 0

    for priority, status, created_s, answered_s, solved_s in rows:
        created, answered, solved = parse(created_s), parse(answered_s), parse(solved_s)
        ws = week_start(created)
        if ws in volume:
            volume[ws] += 1
        if answered:
            reply_hours[priority].append(hours_between(created, answered))
        if solved:
            solve_hours[priority].append(hours_between(created, solved))

        # A target is breached when it was met late, or is still unmet and past due.
        reply_target, solve_target = SLA_HOURS[priority]
        reply_took = hours_between(created, answered or now)
        solve_took = hours_between(created, solved or now)
        reply_breached = reply_took > reply_target
        solve_breached = solve_took > solve_target
        if reply_breached:
            breaches[priority]["first_reply"] += 1
        if solve_breached:
            breaches[priority]["solve"] += 1
        if reply_breached or solve_breached:
            breaches[priority]["tickets"] += 1
            breached_total += 1

    def med(values: list[float]) -> float | None:
        return round(median(values), 1) if values else None

    solved_count = sum(1 for r in rows if r.status == "Solved")
    return {
        "generated_at": now.isoformat(timespec="seconds"),
        "totals": {
            "tickets": len(rows),
            "open": len(rows) - solved_count,
            "solved": solved_count,
            "breached": breached_total,
        },
        "volume_by_week": [
            {"week": s.date().isoformat(), "tickets": volume[s]} for s in starts
        ],
        "response_times": [
            {
                "priority": p,
                "median_first_reply_hours": med(reply_hours[p]),
                "median_solve_hours": med(solve_hours[p]),
                "first_reply_target_hours": SLA_HOURS[p][0],
                "solve_target_hours": SLA_HOURS[p][1],
            }
            for p in db.PRIORITIES
        ],
        "breaches": [{"priority": p, **breaches[p]} for p in db.PRIORITIES],
        # Ratings arrive with feature 5. Until then there is nothing to chart.
        "satisfaction": None,
    }
