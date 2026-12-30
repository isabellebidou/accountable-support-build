def test_meta(client):
    m = client.get("/api/meta").json()
    assert m["statuses"] == ["New", "Open", "Waiting on customer", "Solved"]
    assert m["priorities"] == ["Low", "Normal", "High", "Urgent"]
    assert len(m["organizations"]) == 24 and len(m["team"]) == 4
    assert len(m["contacts"]) > 24


def test_list_all_and_default_order(client):
    data = client.get("/api/tickets").json()
    assert data["total"] == 150
    numbers = [t["number"] for t in data["tickets"]]
    assert numbers == sorted(numbers, reverse=True)


def test_filters(client):
    meta = client.get("/api/meta").json()
    assert all(t["status"] == "Open" for t in client.get("/api/tickets", params={"status": "Open"}).json()["tickets"])
    assert all(t["priority"] == "Urgent" for t in client.get("/api/tickets", params={"priority": "Urgent"}).json()["tickets"])
    org = meta["organizations"][0]
    rows = client.get("/api/tickets", params={"organization_id": org["id"]}).json()["tickets"]
    assert rows and all(t["organization"] == org["name"] for t in rows)
    member = meta["team"][0]
    rows = client.get("/api/tickets", params={"assignee": member["id"]}).json()["tickets"]
    assert rows and all(t["assignee"] == member["name"] for t in rows)
    rows = client.get("/api/tickets", params={"assignee": "none"}).json()["tickets"]
    assert rows and all(t["assignee"] is None for t in rows)


def test_filters_combine(client):
    all_open = client.get("/api/tickets", params={"status": "Open"}).json()["total"]
    open_high = client.get("/api/tickets", params={"status": "Open", "priority": "High"}).json()["total"]
    assert 0 <= open_high < all_open


def test_search_subject_customer_and_organization(client):
    rows = client.get("/api/tickets", params={"q": "wi-fi"}).json()["tickets"]
    assert rows and all("wi-fi" in t["subject"].lower() for t in rows)
    rows = client.get("/api/tickets", params={"q": "priya"}).json()["tickets"]
    assert rows and all("priya" in t["customer"].lower() for t in rows)
    rows = client.get("/api/tickets", params={"q": "harbor"}).json()["tickets"]
    assert rows and all("harbor" in t["organization"].lower() for t in rows)
    assert client.get("/api/tickets", params={"q": "zzzzqqq"}).json()["total"] == 0


def test_sorting(client):
    rows = client.get("/api/tickets", params={"sort": "priority", "dir": "desc"}).json()["tickets"]
    ranks = ["Low", "Normal", "High", "Urgent"]
    values = [ranks.index(t["priority"]) for t in rows]
    assert values == sorted(values, reverse=True)
    rows = client.get("/api/tickets", params={"sort": "subject", "dir": "asc"}).json()["tickets"]
    subjects = [t["subject"].lower() for t in rows]
    assert subjects == sorted(subjects)
    rows = client.get("/api/tickets", params={"sort": "created", "dir": "asc"}).json()["tickets"]
    assert [t["created_at"] for t in rows] == sorted(t["created_at"] for t in rows)
    assert client.get("/api/tickets", params={"sort": "bogus"}).status_code == 422


def test_create_ticket_and_persists(client):
    meta = client.get("/api/meta").json()
    contact = meta["contacts"][0]
    before = client.get("/api/tickets").json()["total"]
    r = client.post(
        "/api/tickets",
        json={"subject": "  Printer jam ", "contact_id": contact["id"], "priority": "High",
              "assignee_id": meta["team"][0]["id"], "message": "It keeps jamming."},
    )
    assert r.status_code == 201
    t = r.json()
    assert t["subject"] == "Printer jam" and t["status"] == "New" and t["priority"] == "High"
    assert t["customer"] == contact["name"] and t["first_answered_at"] is None
    assert t["number"] > 1150
    assert client.get("/api/tickets").json()["total"] == before + 1
    assert client.get("/api/tickets", params={"q": "printer jam"}).json()["total"] >= 1


def test_create_ticket_validation(client):
    cid = client.get("/api/meta").json()["contacts"][0]["id"]
    assert client.post("/api/tickets", json={"subject": " ", "contact_id": cid, "message": "x"}).status_code == 422
    assert client.post("/api/tickets", json={"subject": "a", "contact_id": 99999, "message": "x"}).status_code == 422
    assert client.post("/api/tickets", json={"subject": "a", "contact_id": cid, "message": "x", "priority": "Huge"}).status_code == 422
    assert client.post("/api/tickets", json={"subject": "a", "contact_id": cid, "message": "x", "assignee_id": 999}).status_code == 422
    assert client.post("/api/tickets", json={"subject": "a", "contact_id": cid, "message": ""}).status_code == 422


def test_tickets_carry_sla_and_breached_filter(client):
    rows = client.get("/api/tickets").json()["tickets"]
    assert all({"first_reply", "solve", "breached"} <= set(t["sla"]) for t in rows)
    breached = client.get("/api/tickets", params={"sla": "breached"}).json()["tickets"]
    assert breached and len(breached) < len(rows)
    assert all(t["sla"]["breached"] for t in breached)
    assert {t["number"] for t in breached} == {t["number"] for t in rows if t["sla"]["breached"]}
    assert any(t["sla"]["due_soon"] for t in rows)
    assert client.get("/api/tickets", params={"sla": "bogus"}).status_code == 422


def test_new_ticket_starts_on_track(client):
    cid = client.get("/api/meta").json()["contacts"][0]["id"]
    t = client.post("/api/tickets", json={"subject": "x", "contact_id": cid, "priority": "Urgent", "message": "m"}).json()
    assert t["sla"]["first_reply"]["state"] == "on_track" and not t["sla"]["breached"]


def _new_ticket(client, assignee=True):
    meta = client.get("/api/meta").json()
    r = client.post(
        "/api/tickets",
        json={"subject": "Detail test", "contact_id": meta["contacts"][0]["id"], "priority": "Normal",
              "assignee_id": meta["team"][0]["id"] if assignee else None, "message": "Help please."},
    )
    return r.json()["number"], meta


def test_ticket_detail_oldest_first(client):
    d = client.get("/api/tickets/1001").json()
    assert d["number"] == 1001 and d["customer_email"].endswith(".example")
    times = [e["created_at"] for e in d["events"]]
    assert d["events"][0]["kind"] == "customer" and times == sorted(times)
    assert client.get("/api/tickets/999999").status_code == 404


def test_reply_sets_first_answered_but_note_does_not(client):
    number, meta = _new_ticket(client)
    d = client.post(f"/api/tickets/{number}/events", json={"kind": "note", "body": "Check the router"}).json()
    assert d["first_answered_at"] is None
    assert d["events"][-1]["kind"] == "note" and d["events"][-1]["author"] == meta["team"][0]["name"]
    d = client.post(f"/api/tickets/{number}/events", json={"kind": "reply", "body": " On it "}).json()
    first = d["first_answered_at"]
    assert first and d["events"][-1]["body"] == "On it"
    d = client.post(f"/api/tickets/{number}/events", json={"kind": "reply", "body": "Again"}).json()
    assert d["first_answered_at"] == first


def test_customer_answer_is_written_as_customer(client):
    number, _ = _new_ticket(client, assignee=False)
    d = client.post(f"/api/tickets/{number}/events", json={"kind": "customer", "body": "Still broken"}).json()
    assert d["events"][-1]["author"] == d["customer"] and d["first_answered_at"] is None


def test_reply_needs_assignee_and_text(client):
    number, _ = _new_ticket(client, assignee=False)
    assert client.post(f"/api/tickets/{number}/events", json={"kind": "reply", "body": "Hi"}).status_code == 422
    number, _ = _new_ticket(client)
    assert client.post(f"/api/tickets/{number}/events", json={"kind": "reply", "body": "  "}).status_code == 422
    assert client.post(f"/api/tickets/{number}/events", json={"kind": "shout", "body": "x"}).status_code == 422
    assert client.post("/api/tickets/999999/events", json={"kind": "note", "body": "x"}).status_code == 404


def test_changes_are_recorded_and_persist(client):
    number, meta = _new_ticket(client)
    other = meta["team"][1]
    d = client.patch(f"/api/tickets/{number}", json={"status": "Open", "priority": "Urgent", "assignee_id": other["id"]}).json()
    assert (d["status"], d["priority"], d["assignee"]) == ("Open", "Urgent", other["name"])
    changes = [(e["field"], e["old_value"], e["new_value"]) for e in d["events"] if e["kind"] == "change"]
    assert changes == [("status", "New", "Open"), ("priority", "Normal", "Urgent"), ("assignee", meta["team"][0]["name"], other["name"])]
    assert client.get(f"/api/tickets/{number}").json()["status"] == "Open"
    # No change, no event
    d = client.patch(f"/api/tickets/{number}", json={"status": "Open"}).json()
    assert len([e for e in d["events"] if e["kind"] == "change"]) == 3


def test_solving_and_reopening(client):
    number, _ = _new_ticket(client)
    d = client.patch(f"/api/tickets/{number}", json={"status": "Solved"}).json()
    assert d["solved_at"]
    d = client.patch(f"/api/tickets/{number}", json={"status": "Open"}).json()
    assert d["solved_at"] is None


def test_unassign_and_validation(client):
    number, _ = _new_ticket(client)
    d = client.patch(f"/api/tickets/{number}", json={"unassign": True}).json()
    assert d["assignee"] is None and d["events"][-1]["new_value"] == "Nobody"
    assert client.patch(f"/api/tickets/{number}", json={"status": "Bogus"}).status_code == 422
    assert client.patch(f"/api/tickets/{number}", json={"priority": "Huge"}).status_code == 422
    assert client.patch(f"/api/tickets/{number}", json={"assignee_id": 999}).status_code == 422
    assert client.patch("/api/tickets/999999", json={"status": "Open"}).status_code == 404


def _ticket(client, solved: bool, rated: bool | None = None):
    rows = client.get("/api/tickets", params={"status": "Solved" if solved else "Open"}).json()["tickets"]
    for t in rows:
        if rated is None or (t["rating"] is not None) == rated:
            return t
    raise AssertionError("no matching ticket")


def test_list_shows_ratings(client):
    rows = client.get("/api/tickets", params={"status": "Solved"}).json()["tickets"]
    assert any(t["rating"] for t in rows)
    assert all(t["rating"] is None or 1 <= t["rating"] <= 5 for t in rows)
    assert all(t["rating"] is None for t in client.get("/api/tickets", params={"status": "Open"}).json()["tickets"])


def test_sort_by_rating(client):
    rows = client.get("/api/tickets", params={"sort": "rating", "dir": "desc"}).json()["tickets"]
    scores = [t["rating"] or 0 for t in rows]
    assert scores == sorted(scores, reverse=True)


def test_rate_a_solved_ticket(client):
    t = _ticket(client, solved=True, rated=False)
    page = client.get(f"/api/satisfaction/{t['number']}").json()
    assert page["solved"] and page["rating"] is None
    r = client.post(f"/api/satisfaction/{t['number']}", json={"rating": 4, "comment": "  Thanks  "})
    assert r.status_code == 201
    assert r.json()["rating"] == 4 and r.json()["comment"] == "Thanks"
    listed = [x for x in client.get("/api/tickets", params={"q": str(t["number"])}).json()["tickets"] if x["number"] == t["number"]][0]
    assert listed["rating"] == 4 and listed["rating_comment"] == "Thanks"


def test_cannot_rate_twice_or_before_solved_or_out_of_range(client):
    rated = _ticket(client, solved=True, rated=True)
    assert client.post(f"/api/satisfaction/{rated['number']}", json={"rating": 5}).status_code == 409
    open_ticket = _ticket(client, solved=False)
    assert client.post(f"/api/satisfaction/{open_ticket['number']}", json={"rating": 5}).status_code == 409
    unrated = _ticket(client, solved=True, rated=False)
    for bad in (0, 6):
        assert client.post(f"/api/satisfaction/{unrated['number']}", json={"rating": bad}).status_code == 422
    assert client.get("/api/satisfaction/999999").status_code == 404
