from sqlalchemy import func, select

from backend import db, seed
from backend.db import contacts, organizations, team_members, ticket_events, tickets
from backend.seed_data import ORGANIZATIONS


def count(engine, table, *where):
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(table).where(*where)).scalar_one()


def test_sample_data_shape(engine):
    assert count(engine, tickets) == 150
    assert count(engine, organizations) == len(ORGANIZATIONS) == 24
    assert count(engine, team_members) == 4
    for s in db.STATUSES:
        assert count(engine, tickets, tickets.c.status == s) > 0
    for p in db.PRIORITIES:
        assert count(engine, tickets, tickets.c.priority == p) > 0
    for kind in ("customer", "reply", "note", "change"):
        assert count(engine, ticket_events, ticket_events.c.kind == kind) > 0


def test_main_contacts_and_example_emails(engine):
    with engine.connect() as conn:
        names = {r.name for r in conn.execute(select(contacts))}
        emails = [r.email for r in conn.execute(select(contacts))]
    assert {"Sam Carter", "Tomás Reyes", "Li Wei"} <= names
    assert all(e.endswith(".example") for e in emails)


def test_dates_are_relative_to_now(engine):
    with engine.connect() as conn:
        newest = conn.execute(select(func.max(tickets.c.created_at))).scalar_one()
        oldest = conn.execute(select(func.min(tickets.c.created_at))).scalar_one()
    from datetime import datetime, timezone

    now = datetime.now(timezone.utc)
    assert (now - datetime.fromisoformat(newest)).total_seconds() < 24 * 3600
    assert 80 < (now - datetime.fromisoformat(oldest)).days <= 90


def test_solved_and_answered_dates_are_consistent(engine):
    with engine.connect() as conn:
        for t in conn.execute(select(tickets)):
            if t.status == "New":
                assert t.first_answered_at is None and t.solved_at is None
            else:
                assert t.first_answered_at and t.first_answered_at >= t.created_at
            assert (t.status == "Solved") == (t.solved_at is not None)
            if t.solved_at:
                assert t.solved_at >= t.first_answered_at
            if t.status != "New":
                assert t.assignee_id is not None


def test_reseed_replaces_data(engine):
    with engine.begin() as conn:
        conn.execute(tickets.update().where(tickets.c.id == 1001).values(subject="Changed"))
    seed.seed(engine)
    with engine.connect() as conn:
        assert conn.execute(select(tickets.c.subject).where(tickets.c.id == 1001)).scalar_one() != "Changed"
    assert count(engine, tickets) == 150


def test_most_solved_tickets_are_rated(engine):
    from backend.db import ratings

    solved = count(engine, tickets, tickets.c.status == "Solved")
    rated = count(engine, ratings)
    assert 0.6 * solved < rated <= solved
    with engine.connect() as conn:
        scores = {r.rating for r in conn.execute(select(ratings))}
    assert scores <= {1, 2, 3, 4, 5} and len(scores) >= 4
