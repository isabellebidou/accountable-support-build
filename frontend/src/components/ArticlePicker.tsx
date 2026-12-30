import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArticleSummary, getTicketArticles, linkArticle, searchArticles, unlinkArticle } from "../kbApi";

/**
 * Lets the team search the knowledge base and link articles to a ticket, and
 * shows the articles already linked. Meant for the ticket page.
 */
export default function ArticlePicker({ ticketNumber }: { ticketNumber: number }) {
  const [linked, setLinked] = useState<ArticleSummary[]>([]);
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ArticleSummary[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    getTicketArticles(ticketNumber).then(setLinked).catch(() => setError("The linked articles could not be loaded."));
  }, [ticketNumber]);

  useEffect(() => {
    if (!q.trim()) {
      setResults([]);
      return;
    }
    let current = true;
    const id = setTimeout(() => {
      searchArticles(q.trim(), "").then((d) => current && setResults(d.articles)).catch(() => {});
    }, 250);
    return () => {
      current = false;
      clearTimeout(id);
    };
  }, [q]);

  const isLinked = (id: number) => linked.some((a) => a.id === id);

  async function change(action: () => Promise<ArticleSummary[]>) {
    try {
      setLinked(await action());
      setError("");
    } catch {
      setError("The change could not be saved. Please try again.");
    }
  }

  return (
    <section className="panel" aria-labelledby="ticket-articles">
      <h2 id="ticket-articles">Knowledge base articles</h2>
      {error && <p className="error" role="alert">{error}</p>}
      {linked.length === 0 ? (
        <p className="muted">No articles linked yet.</p>
      ) : (
        <ul className="plain-list" aria-label="Linked articles">
          {linked.map((a) => (
            <li key={a.id}>
              <span className="pill category">{a.category}</span>{" "}
              <Link to={`/knowledge-base/${a.id}`}>{a.title}</Link>{" "}
              <button
                className="button link"
                aria-label={`Unlink ${a.title}`}
                onClick={() => change(() => unlinkArticle(ticketNumber, a.id))}
              >
                Unlink
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        type="search"
        className="search"
        placeholder="Search articles to link"
        aria-label="Search articles to link"
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      {q.trim() && results.length === 0 && <p className="muted">No articles match.</p>}
      <ul className="plain-list" aria-label="Matching articles">
        {results.map((a) => (
          <li key={a.id}>
            <strong>{a.title}</strong> <span className="muted">{a.category}</span>{" "}
            {isLinked(a.id) ? (
              <span className="muted">Linked</span>
            ) : (
              <button
                className="button link"
                aria-label={`Link ${a.title}`}
                onClick={() => change(() => linkArticle(ticketNumber, a.id))}
              >
                Link
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
