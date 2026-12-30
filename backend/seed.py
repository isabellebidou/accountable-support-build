"""Fills the database with sample data, and resets it on request.

Run with `npm run seed`. All dates are relative to now, so a fresh copy
always looks current.
"""

import random
import sys
from datetime import datetime, timedelta, timezone

from sqlalchemy import Engine, delete, insert

from . import db
from .db import article_tickets, articles, contacts, organizations, ratings, team_members, ticket_events, tickets
from .seed_articles import ARTICLES
from .seed_data import EXTRA_CONTACTS, INTERNAL_NOTES, ORGANIZATIONS, RATING_COMMENTS, TEAM, TOPICS

TICKET_COUNT = 150
FIRST_TICKET_NUMBER = 1001
DAYS = 90

# Rough hours to a first reply and to a solution by priority, used only to make
# the sample dates look plausible.
REPLY_HOURS = {"Urgent": 1, "High": 4, "Normal": 8, "Low": 24}
SOLVE_HOURS = {"Urgent": 4, "High": 24, "Normal": 72, "Low": 168}


# Age in hours of a recent ticket -> (priority, status), chosen so each is
# within a quarter of one of its SLA targets.
CLOSE_TO_TARGET = {0.85: ("Urgent", "New"), 3.4: ("High", "New"), 6.5: ("Normal", "New"), 20: ("High", "Open")}


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).isoformat(timespec="seconds")


def slug(name: str) -> str:
    return "".join(c for c in name.lower() if c.isalnum())


def email_for(name: str, org: str) -> str:
    first, _, last = name.lower().replace("á", "a").partition(" ")
    last = last.replace(" ", "")
    return f"{first}.{last}@{slug(org)}.example"


def seed(engine: Engine, now: datetime | None = None, rng_seed: int = 42) -> None:
    """Replace everything in the database with sample data."""
    now = (now or datetime.now(timezone.utc)).replace(microsecond=0)
    rng = random.Random(rng_seed)
    rating_rng = random.Random(rng_seed + 1)  # separate, so ratings don't change the other sample data
    db.create_tables(engine)

    with engine.begin() as conn:
        for table in (ratings, article_tickets, articles, ticket_events, tickets, contacts, organizations, team_members):
            conn.execute(delete(table))

        team_ids = []
        for name in TEAM:
            team_ids.append(conn.execute(insert(team_members).values(name=name)).inserted_primary_key[0])
        team_names = dict(zip(team_ids, TEAM))

        # Organizations and their contacts. org_info keeps (industry, [contact ids])
        org_info: list[tuple[str, list[tuple[int, str]]]] = []
        extras = list(EXTRA_CONTACTS)
        for i, (org, industry, main, title) in enumerate(ORGANIZATIONS):
            org_id = conn.execute(insert(organizations).values(name=org, industry=industry)).inserted_primary_key[0]
            people = [(main, title)]
            for k in range(1 + (i % 2)):
                people.append(extras[(i * 2 + k) % len(extras)])
            ids = []
            for name, job in people:
                cid = conn.execute(
                    insert(contacts).values(
                        organization_id=org_id, name=name, email=email_for(name, org), job_title=job
                    )
                ).inserted_primary_key[0]
                ids.append((cid, name))
            org_info.append((industry, ids))

        # Tickets, oldest first so numbers rise with time
        ages = sorted((rng.random() ** 0.8 * DAYS * 24 for _ in range(TICKET_COUNT)), reverse=True)
        # make sure the newest few are very recent, so some are close to a target
        ages[-6:] = [0.85, 1.5, 3.4, 6.5, 13, 20]
        ages.sort(reverse=True)

        subjects: dict[str, list[int]] = {}
        for n, age_hours in enumerate(ages):
            number = FIRST_TICKET_NUMBER + n
            created = now - timedelta(hours=age_hours)
            industry, people = rng.choice(org_info)
            contact_id, contact_name = rng.choice(people)
            first_name = contact_name.split()[0]

            pool = [t for t in TOPICS if t[4] is None or industry in t[4]]
            subject, message, reply, answer, _, prios = rng.choice(pool)
            priority = rng.choice(prios) if rng.random() < 0.8 else rng.choice(db.PRIORITIES)

            # Pick a status. Old tickets are nearly all solved.
            age_days = age_hours / 24
            r = rng.random()
            if age_days > 21:
                status = "Solved" if r < 0.93 else rng.choice(["Open", "Waiting on customer"])
            elif age_days > 4:
                status = "Solved" if r < 0.6 else "Open" if r < 0.8 else "Waiting on customer" if r < 0.93 else "New"
            else:
                status = "Solved" if r < 0.2 else "Open" if r < 0.5 else "Waiting on customer" if r < 0.65 else "New"
            if age_hours < 1:
                status = "New"
            # Pin a few recent tickets so some are always close to a target
            pinned = CLOSE_TO_TARGET.get(age_hours)
            if pinned:
                priority, status = pinned

            assignee = None if status == "New" and rng.random() < 0.7 else rng.choice(team_ids)
            if status != "New" and assignee is None:
                assignee = rng.choice(team_ids)

            events: list[dict] = []

            def add(kind, author, when, body="", field=None, old=None, new=None):
                events.append(
                    dict(kind=kind, author=author, body=body, field=field, old_value=old,
                         new_value=new, created_at=iso(when))
                )

            add("customer", contact_name, created, message)

            first_answered = None
            solved = None
            if status != "New":
                # Most first replies are quick, a few are late
                factor = rng.choice([0.1, 0.2, 0.3, 0.5, 0.7, 0.9, 1.4, 2.5])
                delay = max(REPLY_HOURS[priority] * factor, 0.1)
                first_answered = created + timedelta(hours=delay)
                if first_answered > now:
                    first_answered = created + (now - created) / 2
                author = team_names[assignee]
                add("change", author, first_answered - timedelta(seconds=30), field="assignee",
                    old="Nobody", new=author)
                add("reply", author, first_answered, f"Hi {first_name}, {reply[0].lower() + reply[1:]}")
                add("change", author, first_answered + timedelta(seconds=1), field="status",
                    old="New", new="Open")
                if rng.random() < 0.3:
                    add("note", author, first_answered + timedelta(minutes=10), rng.choice(INTERNAL_NOTES))
                if rng.random() < 0.15:
                    other = rng.choice(PRIORITY_CHANGES[priority])
                    add("change", author, first_answered + timedelta(minutes=15), field="priority",
                        old=other, new=priority)

                current = first_answered
                if status == "Waiting on customer":
                    add("change", author, current + timedelta(minutes=5), field="status",
                        old="Open", new="Waiting on customer")
                elif status == "Solved":
                    answer_at = current + timedelta(hours=rng.uniform(0.5, 6))
                    solved = created + timedelta(hours=SOLVE_HOURS[priority] * rng.choice([0.2, 0.4, 0.6, 0.9, 1.3]))
                    solved = max(solved, answer_at + timedelta(minutes=20))
                    if solved > now:
                        solved = now - timedelta(minutes=rng.randint(5, 90))
                        solved = max(solved, first_answered + timedelta(minutes=30))
                    answer_at = min(answer_at, solved - timedelta(minutes=10))
                    add("customer", contact_name, answer_at, answer)
                    add("reply", author, solved - timedelta(minutes=1), "Glad that is sorted. We will close this ticket.")
                    add("change", author, solved, field="status", old="Open", new="Solved")

            conn.execute(
                insert(tickets).values(
                    id=number, subject=subject, contact_id=contact_id, priority=priority,
                    status=status, assignee_id=assignee, created_at=iso(created),
                    first_answered_at=iso(first_answered) if first_answered else None,
                    solved_at=iso(solved) if solved else None,
                )
            )
            conn.execute(insert(ticket_events), [dict(ticket_id=number, **e) for e in events])
            subjects.setdefault(subject, []).append(number)

            # Most solved tickets, but not the very newest, have been rated
            if solved and now - solved > timedelta(hours=2) and rating_rng.random() < 0.8:
                score = rating_rng.choices([1, 2, 3, 4, 5], weights=[4, 6, 14, 34, 42])[0]
                comment = rating_rng.choice(RATING_COMMENTS[score]) if rating_rng.random() < 0.6 else ""
                conn.execute(
                    insert(ratings).values(
                        ticket_id=number, rating=score, comment=comment,
                        created_at=iso(solved + timedelta(hours=rating_rng.uniform(0.5, 30))),
                    )
                )

        seed_articles(conn, subjects, now, rng)


def seed_articles(conn, subjects: dict[str, list[int]], now: datetime, rng: random.Random) -> None:
    """Add the sample articles and link them to some of the tickets on the same topic."""
    for i, (title, category, body, topic_subjects) in enumerate(ARTICLES):
        written = now - timedelta(days=DAYS - 3 - i * 5)
        updated = written + timedelta(days=rng.choice([0, 0, 9, 21])) if i % 3 else written
        article_id = conn.execute(
            insert(articles).values(
                title=title, category=category, body=body,
                created_at=iso(written), updated_at=iso(min(updated, now)),
            )
        ).inserted_primary_key[0]
        candidates = [n for s in topic_subjects for n in subjects.get(s, [])]
        linked = {n for n in candidates if rng.random() < 0.6}
        if candidates and not linked:
            linked = {candidates[0]}
        if linked:
            conn.execute(
                insert(article_tickets), [dict(article_id=article_id, ticket_id=n) for n in sorted(linked)]
            )


PRIORITY_CHANGES = {
    "Low": ["Normal"],
    "Normal": ["Low", "High"],
    "High": ["Normal", "Urgent"],
    "Urgent": ["High"],
}


def main() -> None:
    path = db.database_path()
    if "--yes" not in sys.argv:
        answer = input(f"This replaces everything in {path} with the sample data. Continue? [y/N] ")
        if answer.strip().lower() not in ("y", "yes"):
            print("Nothing changed.")
            return
    seed(db.make_engine(path))
    print("Sample data is in place.")


if __name__ == "__main__":
    main()
