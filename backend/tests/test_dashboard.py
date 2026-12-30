from datetime import datetime, timedelta, timezone

from sqlalchemy import delete, insert

from backend import dashboard, db
from backend.db import tickets

NOW = datetime(2026, 6, 17, 12, 0, tzinfo=timezone.utc)  # a Wednesday


def iso(dt):
    return dt.isoformat(timespec="seconds")


def add(engine, priority, created, answered=None, solved=None, status="Open"):
    with engine.begin() as conn:
        conn.execute(
            insert(tickets).values(
                subject="x", contact_id=1, priority=priority, status=status, created_at=iso(created),
                first_answered_at=iso(answered) if answered else None,
                solved_at=iso(solved) if solved else None,
            )
        )


def empty_engine(engine):
    with engine.begin() as conn:
        conn.execute(delete(db.ratings))
        conn.execute(delete(db.article_tickets))
        conn.execute(delete(db.ticket_events))
        conn.execute(delete(tickets))
    return engine


def test_endpoint_matches_the_database(client):
    d = client.get("/api/dashboard").json()
    assert d["totals"]["tickets"] == client.get("/api/tickets").json()["total"] == 150
    assert d["totals"]["open"] + d["totals"]["solved"] == 150
    assert len(d["volume_by_week"]) == dashboard.WEEKS
    # three months of sample data fits inside the weeks shown
    assert sum(w["tickets"] for w in d["volume_by_week"]) == 150
    assert [r["priority"] for r in d["response_times"]] == ["Low", "Normal", "High", "Urgent"]
    # the dashboard counts breaches the same way as the ticket list
    listed = client.get("/api/tickets").json()["tickets"]
    assert d["totals"]["breached"] == sum(1 for t in listed if t["sla"]["breached"])
    assert d["satisfaction"] and all(1 <= w["average"] <= 5 for w in d["satisfaction"])


def test_volume_by_week_starts_on_monday(engine):
    empty_engine(engine)
    add(engine, "Low", NOW - timedelta(days=2))  # Monday 15 June
    add(engine, "Low", NOW - timedelta(days=3))  # Sunday 14 June, the week before
    d = dashboard.build(engine, NOW)
    assert d["volume_by_week"][-1] == {"week": "2026-06-15", "tickets": 1}
    assert d["volume_by_week"][-2] == {"week": "2026-06-08", "tickets": 1}


def test_medians_by_priority(engine):
    empty_engine(engine)
    for hours in (1, 3, 10):
        t = NOW - timedelta(days=5)
        add(engine, "Normal", t, answered=t + timedelta(hours=hours), solved=t + timedelta(hours=hours * 10),
            status="Solved")
    row = next(r for r in dashboard.build(engine, NOW)["response_times"] if r["priority"] == "Normal")
    assert row["median_first_reply_hours"] == 3
    assert row["median_solve_hours"] == 30
    urgent = next(r for r in dashboard.build(engine, NOW)["response_times"] if r["priority"] == "Urgent")
    assert urgent["median_first_reply_hours"] is None


def test_breaches(engine):
    empty_engine(engine)
    t = NOW - timedelta(days=2)
    add(engine, "Urgent", t, answered=t + timedelta(minutes=30), solved=t + timedelta(hours=3), status="Solved")  # met
    add(engine, "Urgent", t, answered=t + timedelta(hours=2), solved=t + timedelta(hours=3), status="Solved")  # late reply
    add(engine, "High", t)  # never answered, 48 hours old: both targets missed
    add(engine, "Low", NOW - timedelta(hours=2))  # still inside both targets
    d = dashboard.build(engine, NOW)
    by = {b["priority"]: b for b in d["breaches"]}
    assert by["Urgent"] == {"priority": "Urgent", "first_reply": 1, "solve": 0, "tickets": 1}
    assert by["High"] == {"priority": "High", "first_reply": 1, "solve": 1, "tickets": 1}
    assert by["Low"]["tickets"] == 0
    assert d["totals"]["breached"] == 2


def test_satisfaction_by_week(engine):
    empty_engine(engine)
    with engine.begin() as conn:
        conn.execute(delete(db.ratings))
    for number, (rating, days_ago) in enumerate([(5, 1), (3, 2), (4, 10)], start=1):
        t = NOW - timedelta(days=days_ago + 1)
        add(engine, "Low", t, answered=t, solved=t, status="Solved")
        with engine.begin() as conn:
            conn.execute(insert(db.ratings).values(
                ticket_id=number, rating=rating, comment="", created_at=iso(NOW - timedelta(days=days_ago))))
    d = dashboard.build(engine, NOW)
    assert d["satisfaction"] == [
        {"week": "2026-06-01", "average": 4.0, "ratings": 1},
        {"week": "2026-06-15", "average": 4.0, "ratings": 2},
    ]
    empty_engine(engine)
    assert dashboard.build(engine, NOW)["satisfaction"] == []
