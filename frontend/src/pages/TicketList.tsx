import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Filters, getMeta, getTickets, Meta, Sort, Ticket } from "../api";
import NewTicketDialog from "../components/NewTicketDialog";
import { PriorityPill, SlaBadge, StatusPill } from "../components/Pill";
import RatingCell from "../components/RatingCell";
import { formatCreated } from "../format";

const EMPTY: Filters = { q: "", status: "", priority: "", organization_id: "", assignee: "", sla: "" };

const COLUMNS: { key: string; label: string }[] = [
  { key: "number", label: "No." },
  { key: "subject", label: "Subject" },
  { key: "customer", label: "Customer" },
  { key: "organization", label: "Organization" },
  { key: "priority", label: "Priority" },
  { key: "status", label: "Status" },
  { key: "assignee", label: "Assignee" },
  { key: "created", label: "Created" },
  { key: "rating", label: "Rating" },
];

export default function TicketList() {
  const navigate = useNavigate();
  const [meta, setMeta] = useState<Meta | null>(null);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<Sort>({ column: "number", dir: "desc" });
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const [reload, setReload] = useState(0);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    getMeta().then(setMeta).catch(() => setError("The ticket list could not be loaded."));
  }, []);

  // Wait a moment after typing before searching
  useEffect(() => {
    const id = setTimeout(() => setFilters((f) => (f.q === search ? f : { ...f, q: search })), 250);
    return () => clearTimeout(id);
  }, [search]);

  useEffect(() => {
    let current = true;
    getTickets(filters, sort)
      .then((rows) => {
        if (current) {
          setTickets(rows);
          setError("");
        }
      })
      .catch(() => current && setError("The ticket list could not be loaded."));
    return () => {
      current = false;
    };
  }, [filters, sort, reload]);

  const set = (key: keyof Filters) => (e: React.ChangeEvent<HTMLSelectElement>) =>
    setFilters((f) => ({ ...f, [key]: e.target.value }));

  const filtered = Object.values(filters).some(Boolean);

  function toggleSort(column: string) {
    setSort((s) =>
      s.column === column
        ? { column, dir: s.dir === "asc" ? "desc" : "asc" }
        : { column, dir: column === "number" || column === "created" || column === "priority" || column === "rating" ? "desc" : "asc" },
    );
  }

  return (
    <div>
      <header className="page-header">
        <div>
          <h1>Tickets</h1>
          <p className="hint" aria-live="polite">
            {tickets ? `${tickets.length} ${tickets.length === 1 ? "ticket" : "tickets"}` : "Loading"}
          </p>
        </div>
        <button className="button primary" onClick={() => setAdding(true)} disabled={!meta}>
          New ticket
        </button>
      </header>

      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      <section className="panel filters" aria-label="Search and filters">
        <input
          type="search"
          className="search"
          placeholder="Search subjects and customers"
          aria-label="Search subjects and customers"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select aria-label="Status" value={filters.status} onChange={set("status")}>
          <option value="">All statuses</option>
          {meta?.statuses.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select aria-label="Priority" value={filters.priority} onChange={set("priority")}>
          <option value="">All priorities</option>
          {meta?.priorities.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select aria-label="Organization" value={filters.organization_id} onChange={set("organization_id")}>
          <option value="">All organizations</option>
          {meta?.organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </select>
        <select aria-label="SLA" value={filters.sla} onChange={set("sla")}>
          <option value="">All tickets</option>
          <option value="breached">Breached only</option>
        </select>
        <select aria-label="Assignee" value={filters.assignee} onChange={set("assignee")}>
          <option value="">Everyone</option>
          <option value="none">Nobody yet</option>
          {meta?.team.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {filtered && (
          <button
            className="button link"
            onClick={() => {
              setSearch("");
              setFilters(EMPTY);
            }}
          >
            Clear filters
          </button>
        )}
      </section>

      <section className="panel table-panel">
        {error && <p className="error" role="alert">{error}</p>}
        <table>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th
                  key={c.key}
                  aria-sort={sort.column === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}
                >
                  <button className="sort" onClick={() => toggleSort(c.key)}>
                    {c.label}
                    <span aria-hidden="true" className="arrow">
                      {sort.column === c.key ? (sort.dir === "asc" ? "▲" : "▼") : ""}
                    </span>
                  </button>
                </th>
              ))}
              <th><span className="sort static">Time left</span></th>
            </tr>
          </thead>
          <tbody>
            {tickets?.map((t) => (
              <tr key={t.number} className="clickable" onClick={() => navigate(`/tickets/${t.number}`)}>
                <td className="mono"><Link to={`/tickets/${t.number}`} className="ticket-link" aria-label={`Open ticket ${t.number}`}>#{t.number}</Link></td>
                <td className="subject"><Link to={`/tickets/${t.number}`} className="ticket-link">{t.subject}</Link></td>
                <td>{t.customer}</td>
                <td>{t.organization}</td>
                <td><PriorityPill priority={t.priority} /></td>
                <td><StatusPill status={t.status} /></td>
                <td>{t.assignee ?? <span className="muted">Nobody yet</span>}</td>
                <td className="mono">{formatCreated(t.created_at)}</td>
                <td className="rating-cell"><RatingCell ticket={t} /></td>
                <td className="sla-cell">
                  <SlaBadge label="Reply" target={t.sla.first_reply} />
                  <SlaBadge label="Solve" target={t.sla.solve} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {tickets?.length === 0 && (
          <p className="empty">No tickets match. Try a different search or clear the filters.</p>
        )}
      </section>

      {adding && meta && (
        <NewTicketDialog
          meta={meta}
          onClose={() => setAdding(false)}
          onCreated={(ticket) => {
            setAdding(false);
            setNotice(`Ticket #${ticket.number} was added.`);
            setReload((n) => n + 1);
          }}
        />
      )}
    </div>
  );
}
