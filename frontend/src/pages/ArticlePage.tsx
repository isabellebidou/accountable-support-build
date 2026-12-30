import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { PriorityPill, StatusPill } from "../components/Pill";
import ArticleDialog from "../components/ArticleDialog";
import { formatCreated } from "../format";
import { Article, getArticle, searchArticles } from "../kbApi";

export default function ArticlePage() {
  const { id } = useParams();
  const [article, setArticle] = useState<Article | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setArticle(null);
    setError("");
    getArticle(Number(id)).then(setArticle).catch(() => setError("This article could not be found."));
    searchArticles("", "").then((d) => setCategories(d.categories)).catch(() => {});
  }, [id]);

  if (error) {
    return (
      <div>
        <p className="error" role="alert">{error}</p>
        <Link to="/knowledge-base">Back to the knowledge base</Link>
      </div>
    );
  }
  if (!article) return <p className="hint">Loading</p>;

  return (
    <div>
      <p><Link to="/knowledge-base">Knowledge base</Link></p>
      <header className="page-header">
        <div>
          <span className="pill category">{article.category}</span>
          <h1>{article.title}</h1>
          <p className="hint">Updated {formatCreated(article.updated_at)}</p>
        </div>
        <button className="button secondary" onClick={() => setEditing(true)}>Edit article</button>
      </header>

      {notice && <p className="notice" role="status">{notice}</p>}

      <article className="panel article-body">
        {article.body.split(/\n\s*\n/).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </article>

      <section className="panel" aria-labelledby="linked-tickets">
        <h2 id="linked-tickets">Linked tickets</h2>
        {article.tickets.length === 0 ? (
          <p className="muted">No tickets are linked to this article yet. Link it from a ticket.</p>
        ) : (
          <table>
            <thead>
              <tr><th>No.</th><th>Subject</th><th>Customer</th><th>Priority</th><th>Status</th></tr>
            </thead>
            <tbody>
              {article.tickets.map((t) => (
                <tr key={t.number}>
                  <td className="mono">#{t.number}</td>
                  <td className="subject">{t.subject}</td>
                  <td>{t.customer}, {t.organization}</td>
                  <td><PriorityPill priority={t.priority} /></td>
                  <td><StatusPill status={t.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {editing && (
        <ArticleDialog
          article={article}
          categories={categories}
          onClose={() => setEditing(false)}
          onSaved={(a) => {
            setArticle(a);
            setEditing(false);
            setNotice("Article saved.");
          }}
        />
      )}
    </div>
  );
}
