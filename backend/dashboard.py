"""Numbers for the dashboard, worked out from the tickets table."""

from datetime import datetime, timedelta, timezone
from statistics import median

from sqlalchemy import Engine, select

from . import db
from .db import ratings, tickets
from .sla import HOUR, TARGETS, sla_for

WEEKS = 14  # GUESS: the docs give no range. 14 weeks covers the 90 days of sample data.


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
        rating_rows = conn.execute(select(ratings.c.rating, ratings.c.created_at)).all()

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

        # The same rules as the ticket list: a target met late stays breached.
        sla = sla_for(
            {"priority": priority, "created_at": created_s, "first_answered_at": answered_s, "solved_at": solved_s},
            now,
        )
        reply_breached = sla["first_reply"]["state"] in ("breached", "missed")
        solve_breached = sla["solve"]["state"] in ("breached", "missed")
        if reply_breached:
            breaches[priority]["first_reply"] += 1
        if solve_breached:
            breaches[priority]["solve"] += 1
        if sla["breached"]:
            breaches[priority]["tickets"] += 1
            breached_total += 1

    # Satisfaction: the average rating per week, by the week it was given.
    # GUESS: weeks without ratings are left out of the line, not shown as zero.
    given: dict[datetime, list[int]] = {s: [] for s in starts}
    for value, rated_s in rating_rows:
        ws = week_start(parse(rated_s))
        if ws in given:
            given[ws].append(value)
    satisfaction = [
        {"week": s.date().isoformat(), "average": round(sum(v) / len(v), 2), "ratings": len(v)}
        for s, v in given.items()
        if v
    ]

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
                "first_reply_target_hours": TARGETS[p][0] / HOUR,
                "solve_target_hours": TARGETS[p][1] / HOUR,
            }
            for p in db.PRIORITIES
        ],
        "breaches": [{"priority": p, **breaches[p]} for p in db.PRIORITIES],
        "satisfaction": satisfaction,
    }
