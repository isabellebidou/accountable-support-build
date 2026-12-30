"""The Accountable Support JSON API."""

from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Engine, case, func, insert, or_, select

from . import db, seed, sla
from .db import contacts, organizations, team_members, ticket_events, tickets

PRIORITY_RANK = case(
    *[(tickets.c.priority == p, i) for i, p in enumerate(db.PRIORITIES)], else_=-1
)
STATUS_RANK = case(*[(tickets.c.status == s, i) for i, s in enumerate(db.STATUSES)], else_=-1)

SORTS = {
    "number": tickets.c.id,
    "subject": func.lower(tickets.c.subject),
    "customer": func.lower(contacts.c.name),
    "organization": func.lower(organizations.c.name),
    "priority": PRIORITY_RANK,
    "status": STATUS_RANK,
    "assignee": func.lower(func.coalesce(team_members.c.name, "")),
    "created": tickets.c.created_at,
}


@asynccontextmanager
async def lifespan(app: FastAPI):
    engine = db.make_engine()
    db.create_tables(engine)
    if db.is_empty(engine):
        seed.seed(engine)
    app.state.engine = engine
    yield
    engine.dispose()


app = FastAPI(title="Accountable Support", lifespan=lifespan)


def get_engine() -> Engine:
    return app.state.engine


EngineDep = Annotated[Engine, Depends(get_engine)]

TICKET_COLUMNS = [
    tickets.c.id,
    tickets.c.subject,
    tickets.c.priority,
    tickets.c.status,
    tickets.c.created_at,
    tickets.c.first_answered_at,
    tickets.c.solved_at,
    tickets.c.contact_id,
    contacts.c.name.label("customer"),
    organizations.c.id.label("organization_id"),
    organizations.c.name.label("organization"),
    tickets.c.assignee_id,
    team_members.c.name.label("assignee"),
]

TICKET_FROM = (
    tickets.join(contacts, tickets.c.contact_id == contacts.c.id)
    .join(organizations, contacts.c.organization_id == organizations.c.id)
    .outerjoin(team_members, tickets.c.assignee_id == team_members.c.id)
)


def ticket_row(row) -> dict:
    m = dict(row._mapping)
    m["number"] = m.pop("id")
    m["sla"] = sla.sla_for(m)
    return m


@app.get("/api/meta")
def meta(engine: EngineDep):
    """Everything the list's filters and the new ticket form need."""
    with engine.connect() as conn:
        orgs = conn.execute(select(organizations).order_by(func.lower(organizations.c.name))).mappings().all()
        people = conn.execute(
            select(contacts, organizations.c.name.label("organization"))
            .join(organizations)
            .order_by(func.lower(contacts.c.name))
        ).mappings().all()
        team = conn.execute(select(team_members).order_by(team_members.c.name)).mappings().all()
    return {
        "statuses": db.STATUSES,
        "priorities": db.PRIORITIES,
        "organizations": [dict(o) for o in orgs],
        "contacts": [dict(c) for c in people],
        "team": [dict(t) for t in team],
    }


@app.get("/api/tickets")
def list_tickets(
    engine: EngineDep,
    q: str = "",
    status: str = "",
    priority: str = "",
    organization_id: int | None = None,
    assignee: str = "",  # a team member's id, or "none" for unassigned
    sla_state: Annotated[str, Query(alias="sla")] = "",  # "breached" for tickets past a target
    sort: str = "number",
    direction: Annotated[str, Query(alias="dir")] = "desc",
):
    if sort not in SORTS:
        raise HTTPException(422, f"Unknown sort column: {sort}")
    if direction not in ("asc", "desc"):
        raise HTTPException(422, "dir must be asc or desc")

    conditions = []
    if q.strip():
        like = f"%{q.strip().lower()}%"
        conditions.append(
            or_(
                func.lower(tickets.c.subject).like(like),
                func.lower(contacts.c.name).like(like),
                func.lower(organizations.c.name).like(like),
                func.cast(tickets.c.id, db.String).like(like.lstrip("%#")),
            )
        )
    if status:
        conditions.append(tickets.c.status == status)
    if priority:
        conditions.append(tickets.c.priority == priority)
    if organization_id is not None:
        conditions.append(organizations.c.id == organization_id)
    if assignee == "none":
        conditions.append(tickets.c.assignee_id.is_(None))
    elif assignee:
        try:
            conditions.append(tickets.c.assignee_id == int(assignee))
        except ValueError:
            raise HTTPException(422, "assignee must be an id or none")

    if sla_state not in ("", "breached"):
        raise HTTPException(422, "sla must be breached")

    order = SORTS[sort]
    order = order.desc() if direction == "desc" else order.asc()
    stmt = (
        select(*TICKET_COLUMNS)
        .select_from(TICKET_FROM)
        .where(*conditions)
        .order_by(order, tickets.c.id.desc())
    )
    with engine.connect() as conn:
        rows = [ticket_row(r) for r in conn.execute(stmt)]
    if sla_state == "breached":
        rows = [r for r in rows if r["sla"]["breached"]]
    return {"tickets": rows, "total": len(rows)}


class NewTicket(BaseModel):
    subject: str = Field(min_length=1, max_length=200)
    contact_id: int
    priority: str = "Normal"
    assignee_id: int | None = None
    message: str = Field(min_length=1)

    @field_validator("subject", "message")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be blank")
        return v

    @field_validator("priority")
    @classmethod
    def known_priority(cls, v: str) -> str:
        if v not in db.PRIORITIES:
            raise ValueError("unknown priority")
        return v


@app.post("/api/tickets", status_code=201)
def create_ticket(body: NewTicket, engine: EngineDep):
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with engine.begin() as conn:
        contact = conn.execute(select(contacts.c.name).where(contacts.c.id == body.contact_id)).first()
        if contact is None:
            raise HTTPException(422, "Unknown customer")
        if body.assignee_id is not None and conn.execute(
            select(team_members.c.id).where(team_members.c.id == body.assignee_id)
        ).first() is None:
            raise HTTPException(422, "Unknown assignee")
        number = conn.execute(
            insert(tickets).values(
                subject=body.subject, contact_id=body.contact_id, priority=body.priority,
                status="New", assignee_id=body.assignee_id, created_at=now,
            )
        ).inserted_primary_key[0]
        conn.execute(
            insert(ticket_events).values(
                ticket_id=number, kind="customer", author=contact[0], body=body.message, created_at=now
            )
        )
        row = conn.execute(
            select(*TICKET_COLUMNS).select_from(TICKET_FROM).where(tickets.c.id == number)
        ).first()
    return ticket_row(row)
