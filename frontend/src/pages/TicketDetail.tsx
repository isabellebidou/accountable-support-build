import { FormEvent, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { addEvent, changeTicket, getMeta, getTicket, Meta, TicketChanges, TicketDetail as Detail, TicketEvent } from "../api";
import { Stars } from "../components/RatingCell";
import ArticlePicker from "../components/ArticlePicker";
import { PriorityPill, SlaBadge, StatusPill } from "../components/Pill";
import { formatCreated } from "../format";

const FIELD_LABELS: Record<string, string> = { status: "Status", priority: "Priority", assignee: "Assignee" };

const KINDS = [
  { key: "reply", label: "Reply", button: "Send reply", hint: "Sent to the customer, written as the assignee." },
  { key: "note", label: "Internal note", button: "Add note", hint: "Only the team sees this." },
  { key: "customer", label: "Customer's answer", button: "Record answer", hint: "Record what the customer said back, by email or phone." },
] as const;

function EventView({ event }: { event: TicketEvent }) {
  if (event.kind === "change") {
    return (
      <li className="event change">
        <span>
          <strong>{event.author}</strong> changed {FIELD_LABELS[event.field ?? ""] ?? event.field} from{" "}
          <strong>{event.old_value}</strong> to <strong>{event.new_value}</strong>
        </span>
        <time className="mono muted" dateTime={event.created_at}>{formatCreated(event.created_at)}</time>
      </li>
    );
  }
  const label = event.kind === "note" ? "Internal note" : event.kind === "reply" ? "Reply to customer" : "Customer";
  return (
    <li className={`event message ${event.kind}`} data-kind={event.kind}>
      <header>
        <span>
          <strong>{event.author}</strong>
          <span className="tag">{label}</span>
        </span>
        <time className="mono muted" dateTime={event.created_at}>{formatCreated(event.created_at)}</time>
      </header>
      <p>{event.body}</p>
    </li>
  );
}

export default function TicketDetail() {
  const number = Number(useParams().number);
  const [ticket, setTicket] = useState<Detail | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]["key"]>("reply");
  const [body, setBody] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setTicket(null);
    setError("");
    getTicket(number)
      .then(setTicket)
      .catch((e) => setError(e.message === "Ticket not found" ? "That ticket does not exist." : "The ticket could not be loaded."));
    getMeta().then(setMeta).catch(() => undefined);
  }, [number]);

  async function change(changes: TicketChanges) {
    setFormError("");
    try {
      setTicket(await changeTicket(number, changes));
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "The change could not be saved.");
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      setFormError("Write something first.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      setTicket(await addEvent(number, kind, body.trim()));
      setBody("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "That could not be saved. Please try again.");
    }
    setSaving(false);
  }

  if (error) {
    return (
      <div>
        <p className="error" role="alert">{error}</p>
        <Link to="/tickets" className="button link">Back to tickets</Link>
      </div>
    );
  }
  if (!ticket) return <p className="hint">Loading</p>;

  const current = KINDS.find((k) => k.key === kind)!;
  const needsAssignee = kind !== "customer" && ticket.assignee_id === null;

  return (
    <div>
      <Link to="/tickets" className="back">← All tickets</Link>
      <header className="page-header">
        <div>
          <h1>{ticket.subject}</h1>
          <p className="hint">
            <span className="mono">#{ticket.number}</span> · {ticket.customer}, {ticket.organization} · created{" "}
            {formatCreated(ticket.created_at)}
          </p>
        </div>
        <div className="pills">
          {ticket.sla.breached && <span className="pill sla-flag">Breached</span>}
          {!ticket.sla.breached && ticket.sla.due_soon && <span className="pill sla-flag soon">Close to target</span>}
          <PriorityPill priority={ticket.priority} />
          <StatusPill status={ticket.status} />
        </div>
      </header>

      <div className="detail-grid">
        <div>
          <section className="panel" aria-label="Conversation">
            <ol className="events">
              {ticket.events.map((ev) => (
                <EventView key={ev.id} event={ev} />
              ))}
            </ol>
          </section>

          <section className="panel" aria-label="Add to the ticket">
            <div className="tabs" role="tablist">
              {KINDS.map((k) => (
                <button
                  key={k.key}
                  role="tab"
                  type="button"
                  aria-selected={kind === k.key}
                  className={kind === k.key ? "tab active" : "tab"}
                  onClick={() => {
                    setKind(k.key);
                    setFormError("");
                  }}
                >
                  {k.label}
                </button>
              ))}
            </div>
            <form className="form" onSubmit={submit}>
              <p className="hint">{current.hint}</p>
              {needsAssignee && <p className="hint warn">Assign the ticket to someone first. {current.label === "Reply" ? "Replies" : "Notes"} are written as the assignee.</p>}
              <label>
                <span className="visually-hidden">{current.label}</span>
                <textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} aria-label={current.label} />
              </label>
              {formError && <p className="error" role="alert">{formError}</p>}
              <div className="actions">
                <button className="button primary" disabled={saving || needsAssignee}>{current.button}</button>
              </div>
            </form>
          </section>

          <ArticlePicker ticketNumber={number} />
        </div>

        <aside className="panel side" aria-label="Ticket details">
          <h2>Details</h2>
          <label>Status
            <select value={ticket.status} onChange={(e) => change({ status: e.target.value })}>
              {(meta?.statuses ?? [ticket.status]).map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>Priority
            <select value={ticket.priority} onChange={(e) => change({ priority: e.target.value })}>
              {(meta?.priorities ?? [ticket.priority]).map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>Assignee
            <select
              value={ticket.assignee_id ?? ""}
              onChange={(e) => (e.target.value ? change({ assignee_id: Number(e.target.value) }) : change({ unassign: true }))}
            >
              <option value="">Nobody yet</option>
              {meta?.team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <h2>Response targets</h2>
          <div className="sla-cell sla-panel" aria-label="Response targets">
            <SlaBadge label="Reply" target={ticket.sla.first_reply} />
            <SlaBadge label="Solve" target={ticket.sla.solve} />
          </div>
          <dl>
            <dt>Customer</dt>
            <dd>{ticket.customer}<br /><span className="muted">{ticket.customer_job_title}</span></dd>
            <dt>Email</dt>
            <dd className="mono">{ticket.customer_email}</dd>
            <dt>Organization</dt>
            <dd>{ticket.organization}</dd>
            <dt>First answered</dt>
            <dd>{ticket.first_answered_at ? formatCreated(ticket.first_answered_at) : <span className="muted">Not yet</span>}</dd>
            <dt>Solved</dt>
            <dd>{ticket.solved_at ? formatCreated(ticket.solved_at) : <span className="muted">Not yet</span>}</dd>
            {(ticket.rating || ticket.status === "Solved") && (
              <>
                <dt>Customer rating</dt>
                <dd>
                  {ticket.rating ? (
                    <>
                      <Stars value={ticket.rating} /> <span className="mono">{ticket.rating} out of 5</span>
                      {ticket.rating_comment && <div className="rating-comment">{ticket.rating_comment}</div>}
                    </>
                  ) : (
                    <span className="muted">Not rated yet</span>
                  )}
                </dd>
              </>
            )}
            {ticket.status === "Solved" && (
              <>
                <dt>Satisfaction page</dt>
                <dd>
                  <Link to={`/satisfaction/${ticket.number}`} target="_blank" rel="noreferrer" className="survey-link">
                    {window.location.origin}/satisfaction/{ticket.number}
                  </Link>
                </dd>
              </>
            )}
          </dl>
        </aside>
      </div>
    </div>
  );
}
