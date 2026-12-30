"""The knowledge base API: articles, and their links to tickets."""

from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Engine, delete, func, insert, or_, select, update

from .db import article_tickets, articles, contacts, organizations, tickets

router = APIRouter(prefix="/api")


def get_engine(request: Request) -> Engine:
    return request.app.state.engine


EngineDep = Annotated[Engine, Depends(get_engine)]


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def excerpt(body: str, length: int = 160) -> str:
    text = " ".join(body.split())
    return text if len(text) <= length else text[:length].rsplit(" ", 1)[0] + "..."


def article_summary(row) -> dict:
    m = dict(row._mapping)
    m["excerpt"] = excerpt(m.pop("body"))
    return m


def link_count():
    return (
        select(func.count())
        .select_from(article_tickets)
        .where(article_tickets.c.article_id == articles.c.id)
        .scalar_subquery()
        .label("ticket_count")
    )


def search_conditions(q: str, category: str) -> list:
    conditions = []
    for word in q.lower().split():
        like = f"%{word}%"
        conditions.append(
            or_(
                func.lower(articles.c.title).like(like),
                func.lower(articles.c.body).like(like),
                func.lower(articles.c.category).like(like),
            )
        )
    if category:
        conditions.append(articles.c.category == category)
    return conditions


@router.get("/articles")
def list_articles(engine: EngineDep, q: str = "", category: str = ""):
    stmt = (
        select(articles.c.id, articles.c.title, articles.c.category, articles.c.body,
               articles.c.updated_at, link_count())
        .where(*search_conditions(q, category))
        .order_by(func.lower(articles.c.title))
    )
    with engine.connect() as conn:
        rows = [article_summary(r) for r in conn.execute(stmt)]
        categories = [
            r[0] for r in conn.execute(select(articles.c.category).distinct().order_by(articles.c.category))
        ]
    return {"articles": rows, "categories": categories, "total": len(rows)}


def linked_tickets(conn, article_id: int) -> list[dict]:
    stmt = (
        select(tickets.c.id.label("number"), tickets.c.subject, tickets.c.status, tickets.c.priority,
               contacts.c.name.label("customer"), organizations.c.name.label("organization"))
        .select_from(
            article_tickets.join(tickets, article_tickets.c.ticket_id == tickets.c.id)
            .join(contacts, tickets.c.contact_id == contacts.c.id)
            .join(organizations, contacts.c.organization_id == organizations.c.id)
        )
        .where(article_tickets.c.article_id == article_id)
        .order_by(tickets.c.id.desc())
    )
    return [dict(r._mapping) for r in conn.execute(stmt)]


def load_article(conn, article_id: int) -> dict:
    row = conn.execute(select(articles).where(articles.c.id == article_id)).first()
    if row is None:
        raise HTTPException(404, "Article not found")
    return {**row._mapping, "tickets": linked_tickets(conn, article_id)}


@router.get("/articles/{article_id}")
def get_article(article_id: int, engine: EngineDep):
    with engine.connect() as conn:
        return load_article(conn, article_id)


class ArticleIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    category: str = Field(min_length=1, max_length=80)
    body: str = Field(min_length=1)

    @field_validator("title", "category", "body")
    @classmethod
    def not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("must not be blank")
        return v


@router.post("/articles", status_code=201)
def create_article(body: ArticleIn, engine: EngineDep):
    now = now_iso()
    with engine.begin() as conn:
        new_id = conn.execute(
            insert(articles).values(**body.model_dump(), created_at=now, updated_at=now)
        ).inserted_primary_key[0]
        return load_article(conn, new_id)


@router.put("/articles/{article_id}")
def edit_article(article_id: int, body: ArticleIn, engine: EngineDep):
    with engine.begin() as conn:
        result = conn.execute(
            update(articles).where(articles.c.id == article_id).values(**body.model_dump(), updated_at=now_iso())
        )
        if result.rowcount == 0:
            raise HTTPException(404, "Article not found")
        return load_article(conn, article_id)


# Links from a ticket's side

def ticket_articles(conn, number: int) -> list[dict]:
    if conn.execute(select(tickets.c.id).where(tickets.c.id == number)).first() is None:
        raise HTTPException(404, "Ticket not found")
    stmt = (
        select(articles.c.id, articles.c.title, articles.c.category, articles.c.body, articles.c.updated_at)
        .select_from(article_tickets.join(articles, article_tickets.c.article_id == articles.c.id))
        .where(article_tickets.c.ticket_id == number)
        .order_by(func.lower(articles.c.title))
    )
    return [article_summary(r) for r in conn.execute(stmt)]


@router.get("/tickets/{number}/articles")
def get_ticket_articles(number: int, engine: EngineDep):
    with engine.connect() as conn:
        return {"articles": ticket_articles(conn, number)}


class LinkIn(BaseModel):
    article_id: int


@router.post("/tickets/{number}/articles", status_code=201)
def link_article(number: int, body: LinkIn, engine: EngineDep):
    with engine.begin() as conn:
        ticket_articles(conn, number)  # checks the ticket exists
        if conn.execute(select(articles.c.id).where(articles.c.id == body.article_id)).first() is None:
            raise HTTPException(422, "Unknown article")
        already = conn.execute(
            select(article_tickets).where(
                article_tickets.c.article_id == body.article_id, article_tickets.c.ticket_id == number
            )
        ).first()
        if already is None:
            conn.execute(insert(article_tickets).values(article_id=body.article_id, ticket_id=number))
        return {"articles": ticket_articles(conn, number)}


@router.delete("/tickets/{number}/articles/{article_id}")
def unlink_article(number: int, article_id: int, engine: EngineDep):
    with engine.begin() as conn:
        ticket_articles(conn, number)
        conn.execute(
            delete(article_tickets).where(
                article_tickets.c.article_id == article_id, article_tickets.c.ticket_id == number
            )
        )
        return {"articles": ticket_articles(conn, number)}
