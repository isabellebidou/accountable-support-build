"""Database tables and connection, using SQLAlchemy Core with a SQLite file."""

import os
from pathlib import Path

from sqlalchemy import (
    Column,
    Engine,
    ForeignKey,
    Integer,
    MetaData,
    String,
    Table,
    Text,
    create_engine,
    event,
    func,
    select,
)

ROOT = Path(__file__).resolve().parent.parent

STATUSES = ["New", "Open", "Waiting on customer", "Solved"]
PRIORITIES = ["Low", "Normal", "High", "Urgent"]

metadata = MetaData()

team_members = Table(
    "team_members",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False),
)

organizations = Table(
    "organizations",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String, nullable=False, unique=True),
    Column("industry", String, nullable=False),
)

contacts = Table(
    "contacts",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("organization_id", Integer, ForeignKey("organizations.id"), nullable=False),
    Column("name", String, nullable=False),
    Column("email", String, nullable=False),
    Column("job_title", String, nullable=False),
)

tickets = Table(
    "tickets",
    metadata,
    Column("id", Integer, primary_key=True),  # the ticket number
    Column("subject", String, nullable=False),
    Column("contact_id", Integer, ForeignKey("contacts.id"), nullable=False),
    Column("priority", String, nullable=False),
    Column("status", String, nullable=False),
    Column("assignee_id", Integer, ForeignKey("team_members.id"), nullable=True),
    Column("created_at", String, nullable=False),
    Column("first_answered_at", String, nullable=True),
    Column("solved_at", String, nullable=True),
)

# Everything that happens on a ticket, oldest first. kind is one of
# "customer" (a message from the customer), "reply" (a reply to the customer),
# "note" (internal) or "change" (status, priority or assignee changed).
ticket_events = Table(
    "ticket_events",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("ticket_id", Integer, ForeignKey("tickets.id"), nullable=False),
    Column("kind", String, nullable=False),
    Column("author", String, nullable=False),
    Column("body", Text, nullable=False, default=""),
    Column("field", String, nullable=True),
    Column("old_value", String, nullable=True),
    Column("new_value", String, nullable=True),
    Column("created_at", String, nullable=False),
)

# One rating per solved ticket, from 1 to 5, with an optional comment.
ratings = Table(
    "ratings",
    metadata,
    Column("ticket_id", Integer, ForeignKey("tickets.id"), primary_key=True),
    Column("rating", Integer, nullable=False),
    Column("comment", Text, nullable=False, default=""),
    Column("created_at", String, nullable=False),
)

# Knowledge base articles. The body is plain text; blank lines separate paragraphs.
articles = Table(
    "articles",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("title", String, nullable=False),
    Column("category", String, nullable=False),
    Column("body", Text, nullable=False),
    Column("created_at", String, nullable=False),
    Column("updated_at", String, nullable=False),
)

# Which articles are linked to which tickets (many to many).
article_tickets = Table(
    "article_tickets",
    metadata,
    Column("article_id", Integer, ForeignKey("articles.id"), primary_key=True),
    Column("ticket_id", Integer, ForeignKey("tickets.id"), primary_key=True),
)


def database_path() -> str:
    return os.environ.get("SUPPORT_DB") or str(ROOT / "data" / "support.db")


def make_engine(path: str | None = None) -> Engine:
    path = path or database_path()
    if path != ":memory:":
        Path(path).parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(f"sqlite:///{path}")

    @event.listens_for(engine, "connect")
    def _pragmas(dbapi_conn, _record):  # pragma: no cover - trivial
        cur = dbapi_conn.cursor()
        cur.execute("PRAGMA foreign_keys=ON")
        cur.close()

    return engine


def create_tables(engine: Engine) -> None:
    metadata.create_all(engine)


def is_empty(engine: Engine) -> bool:
    with engine.connect() as conn:
        return conn.execute(select(func.count()).select_from(tickets)).scalar_one() == 0
