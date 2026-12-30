from sqlalchemy import func, select

from backend import db
from backend.db import article_tickets, articles


def test_seed_has_articles_with_links(engine):
    with engine.connect() as conn:
        n = conn.execute(select(func.count()).select_from(articles)).scalar_one()
        linked = conn.execute(select(func.count(func.distinct(article_tickets.c.article_id)))).scalar_one()
        links = conn.execute(select(func.count()).select_from(article_tickets)).scalar_one()
    assert n == 15 and linked >= 12 and links > 20


def test_list_and_search(client):
    data = client.get("/api/articles").json()
    assert data["total"] == 15 and len(data["categories"]) >= 5
    assert all("body" not in a and a["excerpt"] for a in data["articles"])
    titles = [a["title"].lower() for a in data["articles"]]
    assert titles == sorted(titles)

    rows = client.get("/api/articles", params={"q": "wi-fi"}).json()["articles"]
    assert rows and any("Wi-Fi" in a["title"] for a in rows)
    # every word must match, in the title, category or body
    both = client.get("/api/articles", params={"q": "backup nightly"}).json()["articles"]
    assert [a["title"] for a in both] == ["Reading the nightly backup report"]
    assert client.get("/api/articles", params={"q": "zzzzqqq"}).json()["total"] == 0

    cat = data["categories"][0]
    rows = client.get("/api/articles", params={"category": cat}).json()["articles"]
    assert rows and all(a["category"] == cat for a in rows)


def test_article_shows_linked_tickets(client):
    listing = client.get("/api/articles").json()["articles"]
    with_links = next(a for a in listing if a["ticket_count"] > 0)
    article = client.get(f"/api/articles/{with_links['id']}").json()
    assert len(article["tickets"]) == with_links["ticket_count"]
    assert {"number", "subject", "status", "customer", "organization"} <= set(article["tickets"][0])
    assert client.get("/api/articles/99999").status_code == 404


def test_create_and_edit_article_persist(client):
    created = client.post(
        "/api/articles", json={"title": " Resetting a till ", "category": "Everyday fixes", "body": "Hold the button."}
    )
    assert created.status_code == 201
    art = created.json()
    assert art["title"] == "Resetting a till" and art["tickets"] == []

    edited = client.put(
        f"/api/articles/{art['id']}",
        json={"title": "Resetting a till", "category": "Equipment", "body": "Hold the button for ten seconds."},
    ).json()
    assert edited["category"] == "Equipment" and "ten seconds" in edited["body"]
    assert client.get(f"/api/articles/{art['id']}").json()["body"] == edited["body"]
    assert "Equipment" in client.get("/api/articles").json()["categories"]


def test_article_validation(client):
    bad = {"title": "  ", "category": "X", "body": "y"}
    assert client.post("/api/articles", json=bad).status_code == 422
    assert client.put("/api/articles/1", json={**bad, "title": "ok", "body": ""}).status_code == 422
    ok = {"title": "t", "category": "c", "body": "b"}
    assert client.put("/api/articles/99999", json=ok).status_code == 404


def test_link_and_unlink_from_a_ticket(client):
    art = client.post("/api/articles", json={"title": "T", "category": "C", "body": "B"}).json()
    number = client.get("/api/tickets").json()["tickets"][0]["number"]
    before = len(client.get(f"/api/tickets/{number}/articles").json()["articles"])

    r = client.post(f"/api/tickets/{number}/articles", json={"article_id": art["id"]})
    assert r.status_code == 201 and len(r.json()["articles"]) == before + 1
    # linking twice changes nothing
    r = client.post(f"/api/tickets/{number}/articles", json={"article_id": art["id"]})
    assert len(r.json()["articles"]) == before + 1
    shown = client.get(f"/api/articles/{art['id']}").json()["tickets"]
    assert [t["number"] for t in shown] == [number]

    r = client.delete(f"/api/tickets/{number}/articles/{art['id']}")
    assert len(r.json()["articles"]) == before
    assert client.get(f"/api/articles/{art['id']}").json()["tickets"] == []


def test_link_errors(client):
    assert client.get("/api/tickets/999999/articles").status_code == 404
    assert client.post("/api/tickets/999999/articles", json={"article_id": 1}).status_code == 404
    number = client.get("/api/tickets").json()["tickets"][0]["number"]
    assert client.post(f"/api/tickets/{number}/articles", json={"article_id": 99999}).status_code == 422
