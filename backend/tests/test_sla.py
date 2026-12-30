from datetime import datetime, timedelta, timezone

from backend import sla

NOW = datetime(2026, 6, 15, 12, 0, tzinfo=timezone.utc)


def ticket(priority, age, answered_after=None, solved_after=None):
    created = NOW - age
    iso = lambda d: d.isoformat()
    return {
        "priority": priority,
        "created_at": iso(created),
        "first_answered_at": iso(created + answered_after) if answered_after is not None else None,
        "solved_at": iso(created + solved_after) if solved_after is not None else None,
    }


def test_targets_per_priority():
    expected = {
        "Urgent": (1, 4), "High": (4, 24), "Normal": (8, 72), "Low": (24, 168),
    }
    for priority, (reply_h, solve_h) in expected.items():
        r = sla.sla_for(ticket(priority, timedelta(0)), NOW)
        assert r["first_reply"]["seconds_left"] == reply_h * 3600
        assert r["solve"]["seconds_left"] == solve_h * 3600


def test_on_track_due_soon_and_breached():
    r = sla.sla_for(ticket("High", timedelta(hours=1)), NOW)
    assert r["first_reply"]["state"] == "on_track" and not r["breached"] and not r["due_soon"]
    r = sla.sla_for(ticket("High", timedelta(hours=3, minutes=30)), NOW)
    assert r["first_reply"]["state"] == "due_soon" and r["due_soon"] and not r["breached"]
    r = sla.sla_for(ticket("High", timedelta(hours=5)), NOW)
    assert r["first_reply"]["state"] == "breached" and r["breached"]
    assert r["first_reply"]["seconds_over"] == 3600 and r["first_reply"]["seconds_left"] is None
    assert r["solve"]["state"] == "on_track"


def test_clock_does_not_pause_and_stops_when_answered():
    # Answered in time: the reply target is met and no longer counts down
    r = sla.sla_for(ticket("Urgent", timedelta(hours=3, minutes=30), answered_after=timedelta(minutes=30)), NOW)
    assert r["first_reply"]["state"] == "met" and r["first_reply"]["seconds_left"] is None
    assert r["solve"]["state"] == "due_soon"
    # Answered late: stays breached
    r = sla.sla_for(ticket("Urgent", timedelta(hours=3), answered_after=timedelta(hours=2)), NOW)
    assert r["first_reply"]["state"] == "missed" and r["first_reply"]["seconds_over"] == 3600
    assert r["breached"]


def test_solved_tickets():
    r = sla.sla_for(ticket("Normal", timedelta(days=10), answered_after=timedelta(hours=1), solved_after=timedelta(days=2)), NOW)
    assert r["first_reply"]["state"] == "met" and r["solve"]["state"] == "met" and not r["breached"]
    r = sla.sla_for(ticket("Normal", timedelta(days=10), answered_after=timedelta(hours=1), solved_after=timedelta(days=4)), NOW)
    assert r["solve"]["state"] == "missed" and r["breached"]
    # Solved with no reply: the reply clock stops at the solve time
    r = sla.sla_for(ticket("Low", timedelta(days=3), solved_after=timedelta(hours=2)), NOW)
    assert r["first_reply"]["state"] == "met"
