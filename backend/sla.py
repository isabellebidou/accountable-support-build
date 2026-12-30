"""SLA targets: the time each priority allows for a first reply and for solving.

The clocks run in calendar hours from when the ticket was created and never
pause, not even while a ticket waits on the customer. A clock stops when the
ticket is first answered (reply target) or solved (solve target).

Guesses where the docs are silent:
- A target counts as "due soon" when less than a quarter of its time is left.
- A target met late stays breached, so the ticket keeps its breached flag
  after it is answered or solved.
- The targets follow the ticket's current priority, even if it was changed.
- A ticket solved before any reply stops its reply clock when it was solved.
"""

from datetime import datetime, timedelta, timezone

HOUR = timedelta(hours=1)
DAY = timedelta(days=1)

# priority -> (first reply target, solve target)
TARGETS = {
    "Urgent": (1 * HOUR, 4 * HOUR),
    "High": (4 * HOUR, 1 * DAY),
    "Normal": (8 * HOUR, 3 * DAY),
    "Low": (1 * DAY, 7 * DAY),
}

DUE_SOON_FRACTION = 0.25


def _parse(value: str) -> datetime:
    dt = datetime.fromisoformat(value)
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _target(created: datetime, allowed: timedelta, stopped: datetime | None, now: datetime) -> dict:
    due = created + allowed
    if stopped is not None:
        late = stopped > due
        return {
            "due_at": due.isoformat(timespec="seconds"),
            "state": "missed" if late else "met",
            "seconds_left": None,
            "seconds_over": int((stopped - due).total_seconds()) if late else None,
        }
    left = due - now
    if left < timedelta(0):
        state = "breached"
    elif left < allowed * DUE_SOON_FRACTION:
        state = "due_soon"
    else:
        state = "on_track"
    return {
        "due_at": due.isoformat(timespec="seconds"),
        "state": state,
        "seconds_left": int(left.total_seconds()) if left >= timedelta(0) else None,
        "seconds_over": int(-left.total_seconds()) if left < timedelta(0) else None,
    }


def sla_for(ticket: dict, now: datetime | None = None) -> dict:
    """The two targets for a ticket row, and whether it is breached overall."""
    now = now or datetime.now(timezone.utc)
    created = _parse(ticket["created_at"])
    reply_allowed, solve_allowed = TARGETS[ticket["priority"]]
    solved = _parse(ticket["solved_at"]) if ticket["solved_at"] else None
    answered = _parse(ticket["first_answered_at"]) if ticket["first_answered_at"] else solved
    reply = _target(created, reply_allowed, answered, now)
    solve = _target(created, solve_allowed, solved, now)
    breached = any(t["state"] in ("breached", "missed") for t in (reply, solve))
    due_soon = not breached and any(t["state"] == "due_soon" for t in (reply, solve))
    return {"first_reply": reply, "solve": solve, "breached": breached, "due_soon": due_soon}
